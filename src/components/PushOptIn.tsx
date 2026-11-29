"use client";

import { usePush } from "@/hooks/usePush";

export function PushOptIn() {
  const { status, message, subscribe } = usePush();

  return (
    <div className="panel p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">Event notifications</p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Receive event announcements, session reminders and live slide updates.
          </p>
          {message && <p className="mt-2 text-xs text-[var(--accent-2)]">{message}</p>}
        </div>
        <button
          className="btn btn-teal shrink-0 text-sm"
          onClick={subscribe}
          disabled={status === "subscribed"}
        >
          {status === "subscribed" ? "On" : "Enable"}
        </button>
      </div>
    </div>
  );
}
