"use client";

import { useState } from "react";
import Link from "next/link";

export function FeedbackClient({ sessionId }: { sessionId: string }) {
  const [done, setDone] = useState(false);
  const [comment, setComment] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(rating: number) {
    if (pending) return;
    setPending(true);
    setError(null);

    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, rating, comment }),
      });

      if (!res.ok) {
        setError("Could not save your feedback. Please try again.");
        return;
      }

      try {
        await res.json();
      } catch {
        setError("Could not save your feedback. Please try again.");
        return;
      }

      setDone(true);
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="panel p-6 text-center">
        <p className="display text-2xl font-bold">Thanks</p>
        <Link href="/recap" className="btn btn-primary mt-4">
          See your recap
        </Link>
      </div>
    );
  }

  return (
    <div className="panel space-y-4 p-5">
      <p className="text-sm text-[var(--muted)]">Add an optional comment, then choose a rating to send.</p>
      <input
        className="input"
        placeholder="Optional comment"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={500}
        aria-label="Optional feedback comment"
        disabled={pending}
      />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {[
          { r: 3, label: "Positive", aria: "Positive feedback" },
          { r: 2, label: "Neutral", aria: "Neutral feedback" },
          { r: 1, label: "Needs attention", aria: "Negative feedback" },
        ].map((x) => (
          <button
            key={x.r}
            className="btn btn-ghost text-sm"
            onClick={() => send(x.r)}
            disabled={pending}
            aria-label={x.aria}
            aria-busy={pending}
          >
            <span aria-hidden="true">{x.label}</span>
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
