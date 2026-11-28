"use client";

import { useId, useState } from "react";

export function HelpButton() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const headingId = useId();

  async function send() {
    if (pending || sent) return;
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/help", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: message.trim() || "Need help at the venue",
        }),
      });
      if (!res.ok) {
        let detail = "";
        try {
          const data = await res.json();
          if (data && typeof data.error === "string" && data.error) {
            detail = data.error;
          }
        } catch {
          // Response was not JSON; fall back to a generic message.
        }
        setError(
          detail || `Could not send your request (${res.status}). Please try again.`
        );
        return;
      }
      setSent(true);
      setTimeout(() => {
        setOpen(false);
        setSent(false);
        setMessage("");
      }, 1200);
    } catch {
      setError("Could not send your request. Please check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button
        className="btn btn-ghost fixed bottom-24 right-4 z-30 text-sm shadow-lg"
        onClick={() => setOpen(true)}
      >
        Help
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center">
          <div
            className="panel w-full max-w-md space-y-3 p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby={headingId}
          >
            <h3 id={headingId} className="text-lg font-semibold">
              Info desk
            </h3>
            <textarea
              className="input min-h-24"
              placeholder="Where are you / what’s wrong?"
              aria-label="Message for the info desk"
              maxLength={500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={pending || sent}
            />
            {error && (
              <p className="text-sm text-[var(--danger)]" role="alert">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <button
                className="btn btn-ghost flex-1"
                onClick={() => setOpen(false)}
                disabled={pending || sent}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary flex-1"
                onClick={send}
                disabled={pending || sent}
                aria-busy={pending}
              >
                {sent ? "Sent!" : pending ? "Sending…" : "Send"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
