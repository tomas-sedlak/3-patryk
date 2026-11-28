"use client";

import { useState } from "react";
import Link from "next/link";

export function FeedbackClient({ sessionId }: { sessionId: string }) {
  const [done, setDone] = useState(false);
  const [comment, setComment] = useState("");

  async function send(rating: number) {
    await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, rating, comment }),
    });
    setDone(true);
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
      <div className="flex justify-center gap-3">
        {[
          { r: 3, label: "👍" },
          { r: 2, label: "😐" },
          { r: 1, label: "👎" },
        ].map((x) => (
          <button
            key={x.r}
            className="btn btn-ghost text-3xl"
            onClick={() => send(x.r)}
          >
            {x.label}
          </button>
        ))}
      </div>
      <input
        className="input"
        placeholder="Optional one-liner"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
    </div>
  );
}
