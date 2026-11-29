"use client";

import { useEffect, useEffectEvent } from "react";
import type { RealtimeEvent } from "@/lib/types";

export function useRealtime(channels: string[], onEvent: (event: RealtimeEvent) => void) {
  const notify = useEffectEvent(onEvent);
  const channelKey = channels.join(",");

  useEffect(() => {
    if (!channelKey) return;
    let stopped = false;
    let pending = false;
    let failures = 0;
    let galleryCursor = "";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const interval = channelKey.split(",").some((channel) => channel.startsWith("deck:")) ? 2_000 : 5_000;
    let request: AbortController | undefined;
    const seen = new Map<string, string>();

    async function poll() {
      if (stopped || pending || document.hidden) return;
      pending = true;
      request = new AbortController();
      try {
        const query = new URLSearchParams({ channels: channelKey });
        if (galleryCursor) query.set("since", galleryCursor);
        const response = await fetch(`/api/realtime?${query}`, {
          cache: "no-store", signal: request.signal,
        });
        if (response.status === 401 || response.status === 403) { stopped = true; return; }
        if (!response.ok) throw new Error("Live updates unavailable");
        const body = await response.json() as { events?: RealtimeEvent[] };
        if (!Array.isArray(body.events)) throw new Error("Invalid live update");
        for (const event of body.events) {
          if (event.type !== "gallery" && event.type !== "deck") continue;
          const key = event.type === "gallery" ? `gallery:${event.data.id}` : event.channel;
          const version = event.type === "gallery" ? event.data.createdAt : event.data.updatedAt;
          if (event.type === "gallery" && version > galleryCursor) galleryCursor = version;
          if (seen.get(key) !== version) {
            seen.set(key, version);
            notify(event);
          }
        }
        while (seen.size > 2000) seen.delete(seen.keys().next().value!);
        failures = 0;
      } catch {
        if (!request.signal.aborted) failures++;
      } finally {
        pending = false;
        if (!stopped && !document.hidden) timer = setTimeout(poll, Math.min(30_000, interval * 2 ** failures));
      }
    }

    function visibilityChanged() {
      if (timer) clearTimeout(timer);
      if (document.hidden) request?.abort();
      else void poll();
    }
    document.addEventListener("visibilitychange", visibilityChanged);
    void poll();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      request?.abort();
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [channelKey]);
}
