"use client";

import { useState } from "react";

export function HelpButton() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);

  async function send() {
    await fetch("/api/help", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: message || "Need help at the venue" }),
    });
    setSent(true);
    setTimeout(() => {
      setOpen(false);
      setSent(false);
      setMessage("");
    }, 1200);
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
          <div className="panel w-full max-w-md space-y-3 p-5">
            <h3 className="text-lg font-semibold">Info desk</h3>
            <textarea
              className="input min-h-24"
              placeholder="Where are you / what’s wrong?"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <div className="flex gap-2">
              <button className="btn btn-ghost flex-1" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button className="btn btn-primary flex-1" onClick={send}>
                {sent ? "Sent!" : "Send"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
