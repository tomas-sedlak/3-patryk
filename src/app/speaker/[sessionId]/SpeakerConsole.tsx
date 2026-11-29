"use client";

import { useState } from "react";
import Link from "next/link";

export function SpeakerConsole({
  sessionId,
  title,
  room,
  slides: initialSlides,
  initialIndex,
  initialLive,
}: {
  sessionId: string;
  title: string;
  room: string;
  slides: string[];
  initialIndex: number;
  initialLive: boolean;
}) {
  const [slides, setSlides] = useState(initialSlides);
  const [index, setIndex] = useState(initialIndex);
  const [isLive, setIsLive] = useState(initialLive);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function control(action: string, i?: number) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/decks/${sessionId}/control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, index: i }),
      });
      let data: { error?: string; state?: { currentIndex?: number; isLive?: boolean } } | null = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok) {
        setError(
          typeof data?.error === "string" && data.error
            ? `${data.error} Please try again.`
            : "Could not update the deck. Check your connection and try again."
        );
        return;
      }
      if (
        !data?.state ||
        typeof data.state.currentIndex !== "number" ||
        typeof data.state.isLive !== "boolean"
      ) {
        setError("The server returned an unexpected response. Please try again.");
        return;
      }
      setIndex(data.state.currentIndex);
      setIsLive(data.state.isLive);
      setMsg(action === "live" ? "You’re live — attendees are following." : "");
    } catch {
      setError("Network error — could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      [...files].forEach((f) => form.append("slides", f));
      const res = await fetch(`/api/decks/${sessionId}`, { method: "POST", body: form });
      let data: { error?: string; deck?: { slides?: string[] } } | null = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok) {
        setError(
          typeof data?.error === "string" && data.error
            ? `${data.error} Please try again.`
            : "Upload failed. Check the files and your connection, then try again."
        );
        return;
      }
      if (!data?.deck || !Array.isArray(data.deck.slides)) {
        setError("The server returned an unexpected response. Your slides were not updated.");
        return;
      }
      setSlides(data.deck.slides);
      setIndex(0);
      setIsLive(false);
      setMsg(`Uploaded ${data.deck.slides.length} slides`);
    } catch {
      setError("Network error — could not upload. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="panel p-4">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-[var(--muted)]">{room}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={busy} onClick={() => control("live")}>
            Go live
          </button>
          <button className="btn btn-ghost" disabled={busy} onClick={() => control("end")}>
            End live
          </button>
          <Link href={`/live/${sessionId}`} className="btn btn-teal text-sm">
            Attendee view
          </Link>
        </div>
        {isLive && (
          <p className="mt-3 flex items-center gap-2 text-sm text-[var(--accent)]">
            <span className="pulse-dot" /> Broadcasting slide {index + 1}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-[var(--danger)]">
            {error}
          </p>
        )}
        {msg && (
          <p role="status" className="mt-2 text-sm text-[var(--accent)]">
            {msg}
          </p>
        )}
      </div>

      <div className="panel overflow-hidden">
        <div className="aspect-video bg-[var(--bg-elevated)]">
          {slides[index] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={slides[index]} alt="" className="h-full w-full object-contain" />
          ) : (
            <div className="flex h-full items-center justify-center text-[var(--muted)]">
              Upload slides to begin
            </div>
          )}
        </div>
        <div className="flex gap-2 p-3">
          <button className="btn btn-ghost flex-1" disabled={busy} onClick={() => control("prev")}>
            Prev
          </button>
          <button className="btn btn-ghost flex-1" disabled={busy} onClick={() => control("next")}>
            Next
          </button>
        </div>
      </div>

      <div className="panel p-4">
        <p className="mb-2 text-sm text-[var(--muted)]">Upload images (PNG/JPG) as slides</p>
        <input
          type="file"
          accept="image/*"
          multiple
          disabled={busy}
          onChange={(e) => upload(e.target.files)}
          className="text-sm"
        />
      </div>
    </div>
  );
}
