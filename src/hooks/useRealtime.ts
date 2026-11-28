"use client";

import { useEffect, useRef } from "react";
import type { RealtimeEvent } from "@/lib/types";

export function useRealtime(
  channels: string[],
  onEvent: (event: RealtimeEvent) => void,
) {
  const handler = useRef(onEvent);
  handler.current = onEvent;

  useEffect(() => {
    if (channels.length === 0) return;
    const qs = encodeURIComponent(channels.join(","));
    const es = new EventSource(`/api/realtime?channels=${qs}`);

    es.onmessage = (msg) => {
      try {
        const data = JSON.parse(msg.data) as RealtimeEvent;
        if (data.type === "ping") return;
        handler.current(data);
      } catch {
        // ignore
      }
    };

    return () => es.close();
  }, [channels.join(",")]);
}
