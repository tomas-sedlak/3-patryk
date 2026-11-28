"use client";

import { useState } from "react";

export function OrganizerClient({
  sessions,
  photos: initialPhotos,
  help: initialHelp,
  initialTime,
}: {
  sessions: { id: string; title: string }[];
  photos: { id: string; url: string; approved: boolean }[];
  help: { id: string; message: string; resolved: boolean; createdAt: string }[];
  initialTime: string;
}) {
  const [photos, setPhotos] = useState(initialPhotos);
  const [help, setHelp] = useState(initialHelp);
  const [time, setTime] = useState(initialTime);
  const [message, setMessage] = useState("Room change: Breakout 1 moves to Congress Hall");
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

  async function setDemoTime(frozenAt: string) {
    const res = await fetch("/api/demo-time", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ frozenAt }),
    });
    const data = await res.json();
    if (res.ok) setTime(data.now);
  }

  async function moderate(id: string, approved: boolean) {
    await fetch(`/api/photos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approved }),
    });
    setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, approved } : p)));
  }

  async function resolveHelp(id: string) {
    await fetch("/api/help", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, resolved: true }),
    });
    setHelp((prev) => prev.map((h) => (h.id === id ? { ...h, resolved: true } : h)));
  }

  return (
    <div className="space-y-4">
      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">Demo clock</h2>
        <p className="text-sm text-[var(--muted)]">Current: {time}</p>
        <div className="flex flex-wrap gap-2">
          {["09:30", "10:55", "11:00", "11:55", "12:05"].map((t) => (
            <button key={t} className="btn btn-ghost text-xs" onClick={() => setDemoTime(t)}>
              {t}
            </button>
          ))}
        </div>
      </section>

      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">Web Push</h2>
        <textarea
          className="input min-h-20"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <select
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

      <section className="panel space-y-3 p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Photo moderation</h2>
          <a href="/api/export" className="btn btn-ghost text-xs">
            Export CSV
          </a>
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
                className="absolute bottom-1 right-1 rounded bg-black/70 px-2 py-0.5 text-[10px]"
                onClick={() => moderate(p.id, !p.approved)}
              >
                {p.approved ? "Hide" : "Show"}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">Help desk</h2>
        {help.length === 0 && <p className="text-sm text-[var(--muted)]">Quiet for now.</p>}
        {help.map((h) => (
          <div
            key={h.id}
            className={`rounded-xl border border-[var(--line)] p-3 text-sm ${
              h.resolved ? "opacity-50" : ""
            }`}
          >
            <p>{h.message}</p>
            {!h.resolved && (
              <button className="btn btn-ghost mt-2 text-xs" onClick={() => resolveHelp(h.id)}>
                Resolve
              </button>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
