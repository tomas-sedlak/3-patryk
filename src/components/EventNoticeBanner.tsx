"use client";

import { useEffect, useRef, useState } from "react";
import type { EventNotice } from "@/lib/event-notice";
import { parseEventNotice } from "@/lib/event-notice";

type Props = { initialNotice: EventNotice | null };

const REFRESH_INTERVAL_MS = 30000;

export function EventNoticeBanner({ initialNotice }: Props) {
  const [notice, setNotice] = useState<EventNotice | null>(initialNotice);
  const [error, setError] = useState<string | null>(null);
  const inflight = useRef<AbortController | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    let interval: ReturnType<typeof setInterval> | null = null;

    const refresh = async () => {
      // Only fetch while the page is visible; skip if a request is already running.
      if (!alive.current) return;
      if (typeof document === "undefined" || document.hidden) return;
      if (inflight.current) return;

      const controller = new AbortController();
      inflight.current = controller;

      try {
        const res = await fetch("/api/event-notice", {
          method: "GET",
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("bad status");

        const data: unknown = await res.json();
        if (!data || typeof data !== "object" || !("notice" in data)) {
          throw new Error("missing notice");
        }

        const rawNotice = (data as { notice: unknown }).notice;

        if (rawNotice === null) {
          if (alive.current && !controller.signal.aborted) {
            setNotice(null);
            setError(null);
          }
          return;
        }

        const parsed = parseEventNotice(rawNotice);
        if (!parsed) throw new Error("invalid notice");

        if (alive.current && !controller.signal.aborted) {
          setNotice(parsed);
          setError(null);
        }
      } catch {
        // On any failure (network, bad status, missing/invalid notice) keep the
        // last successful notice and surface a non-blocking error message.
        if (alive.current && !controller.signal.aborted) {
          setError("Event updates temporarily unavailable. Could not refresh event updates.");
        }
      } finally {
        if (inflight.current === controller) inflight.current = null;
      }
    };

    const onVisibilityChange = () => {
      if (typeof document === "undefined") return;
      if (document.hidden) return;
      void refresh();
    };

    const startInterval = () => {
      if (interval) clearInterval(interval);
      interval = setInterval(() => {
        void refresh();
      }, REFRESH_INTERVAL_MS);
    };

    void refresh();
    startInterval();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      alive.current = false;
      if (inflight.current) {
        inflight.current.abort();
        inflight.current = null;
      }
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  if (!notice && !error) return null;

  return (
    <div
      role="status"
      aria-label="Event update"
      aria-live="polite"
      className="space-y-3 p-4 panel border-[var(--line)]"
    >
      {notice ? (
        <div className="space-y-3">
          <h2 className="font-semibold break-words">{notice.title}</h2>
          <p className="whitespace-pre-line break-words">{notice.message}</p>
          <p className="text-[var(--muted)] text-xs">
            Updated {notice.updatedAt} (UTC)
          </p>
        </div>
      ) : null}
      {error ? (
        <p className="text-[var(--muted)] text-xs">{error}</p>
      ) : null}
    </div>
  );
}
