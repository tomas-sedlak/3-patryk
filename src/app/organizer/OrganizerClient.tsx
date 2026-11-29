"use client";

import { useState } from "react";
import { HelpDesk } from "./HelpDesk";
import { OrganizerSection } from "./OrganizerWorkspace";

export function OrganizerClient({
  sessions,
  photos: initialPhotos,
  help: initialHelp,
}: {
  sessions: { id: string; title: string }[];
  photos: { id: string; url: string; approved: boolean }[];
  help: { id: string; message: string; resolved: boolean; createdAt: string }[];
}) {
  const [photos, setPhotos] = useState(initialPhotos);
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [sessionId, setSessionId] = useState(sessions[0]?.id || "main");

  async function broadcast(mode: "broadcast" | "session" | "self") {
    const res = await fetch("/api/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode,
        message,
        sessionId,
        title: mode === "session" ? "Up next" : "TECH FORWARD",
      }),
    });
    const data = await res.json();
    setStatus(res.ok ? `Push sent (${data.sent ?? 0})` : data.error || "Failed");
  }

  async function moderate(id: string, approved: boolean) {
    await fetch(`/api/photos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approved }),
    });
    setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, approved } : p)));
  }

  return (
    <>
      <OrganizerSection name="settings">
      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">Event data</h2>
        <p className="text-sm text-[var(--muted)]">Download the event report as a CSV file.</p>
        <a href="/api/export" className="btn btn-ghost text-sm">Export CSV</a>
      </section>
      </OrganizerSection>
      <OrganizerSection name="communications">
      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">Web Push</h2>
        <textarea
          aria-label="Push announcement message"
          placeholder="Write an announcement for attendees"
          className="input min-h-20"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <select
          aria-label="Push announcement session"
          className="input"
          value={sessionId}
          onChange={(e) => setSessionId(e.target.value)}
        >
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary text-sm" onClick={() => broadcast("broadcast")}>
            Broadcast all
          </button>
          <button className="btn btn-teal text-sm" onClick={() => broadcast("session")}>
            Session targets
          </button>
          <button className="btn btn-ghost text-sm" onClick={() => broadcast("self")}>
            Test me
          </button>
        </div>
        {status && <p className="text-sm text-[var(--accent-2)]">{status}</p>}
      </section>
      <HelpDesk initialRequests={initialHelp} />
      </OrganizerSection>
      <OrganizerSection name="gallery">
      <section className="panel space-y-3 p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Photo moderation</h2>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {photos.map((p) => (
            <div key={p.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.url}
                alt=""
                className={`aspect-square rounded-lg object-cover ${p.approved ? "" : "opacity-40"}`}
              />
              <button
                className="absolute bottom-1 right-1 rounded bg-black/70 px-2 py-1 text-xs text-white"
                onClick={() => moderate(p.id, !p.approved)}
              >
                {p.approved ? "Hide" : "Show"}
              </button>
            </div>
          ))}
        </div>
      </section>
      </OrganizerSection>
    </>
  );
}
