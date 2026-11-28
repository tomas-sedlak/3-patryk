"use client";

import { useState } from "react";
import Link from "next/link";

type Session = {
  id: string;
  title: string;
  start: string;
  end: string;
  track: string | null;
  parallelGroup: string | null;
  venueName: string;
  venueId: string;
};

export function AgendaClient({
  sessions,
  initialPicks,
}: {
  sessions: Session[];
  initialPicks: Record<string, string>;
}) {
  const [picks, setPicks] = useState(initialPicks);
  const [saving, setSaving] = useState<string | null>(null);

  async function pick(sessionId: string) {
    setSaving(sessionId);
    const res = await fetch("/api/agenda/picks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId }),
    });
    const data = await res.json();
    if (res.ok) {
      setPicks((prev) => ({ ...prev, [data.pick.groupKey]: data.pick.sessionId }));
    }
    setSaving(null);
  }

  const groups = new Map<string | null, Session[]>();
  for (const s of sessions) {
    const key = s.parallelGroup;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(s);
  }

  return (
    <div className="space-y-4">
      {[...groups.entries()].map(([group, items]) => (
        <section key={group || items[0].id} className="panel p-4">
          {group ? (
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--warn)]">
              Parallel · choose one
            </p>
          ) : (
            <p className="mb-3 text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
              Main track
            </p>
          )}
          <div className="space-y-3">
            {items.map((s) => {
              const selected = group ? picks[group] === s.id : true;
              const dimmed = Boolean(group && picks[group] && picks[group] !== s.id);
              return (
                <div
                  key={s.id}
                  className={`rounded-xl border p-3 transition ${
                    selected && group
                      ? "border-[rgba(184,242,74,0.5)] bg-[rgba(184,242,74,0.08)]"
                      : "border-[var(--line)]"
                  } ${dimmed ? "opacity-45" : ""}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{s.title}</p>
                      <p className="text-sm text-[var(--muted)]">
                        {s.start}–{s.end} · {s.venueName}
                      </p>
                    </div>
                    {group ? (
                      <button
                        className="btn btn-teal text-xs"
                        disabled={saving === s.id || selected}
                        onClick={() => pick(s.id)}
                      >
                        {selected ? "Selected" : saving === s.id ? "…" : "Pick"}
                      </button>
                    ) : (
                      <Link href={`/map?venue=${s.venueId}`} className="btn btn-ghost text-xs">
                        Map
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
