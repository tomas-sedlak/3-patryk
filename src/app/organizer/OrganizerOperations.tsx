"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import SessionCreator from "./SessionCreator";
import { OrganizerSection } from "./OrganizerWorkspace";
import { useRouter } from "next/navigation";
import { attendeeCsv, programmeCsv, type OrganizerAttendee, type OrganizerSession } from "@/lib/organizer";

type Venue = { id: string; name: string };

function sessionKey(session: OrganizerSession) {
  return JSON.stringify([session.id, session.title, session.start, session.end, session.venueId]);
}

function SessionEditor({ session, venues, onSaved }: {
  session: OrganizerSession;
  venues: Venue[];
  onSaved: (session: OrganizerSession) => void;
}) {
  const [title, setTitle] = useState(session.title);
  const [start, setStart] = useState(session.start);
  const [end, setEnd] = useState(session.end);
  const [venueId, setVenueId] = useState(session.venueId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const changed = title !== session.title || start !== session.start ||
    end !== session.end || venueId !== session.venueId;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !changed) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/organizer/sessions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: session.id, title, start, end, venueId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save this session.");
      if (!data.session) throw new Error("The server did not return the saved session.");
      onSaved(data.session);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Connection lost. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 rounded-xl border border-[var(--line)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{session.title}</h3>
        <p className="text-sm text-[var(--muted)]">
          {session.picks} agenda picks · {session.checkIns} session check-ins
        </p>
      </div>
      <fieldset disabled={saving} className="min-w-0 space-y-3">
        <label className="block space-y-1 text-sm">
          <span>Session title</span>
          <input className="input" value={title} onChange={(event) => setTitle(event.target.value)}
            required maxLength={200} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block min-w-0 space-y-1 text-sm">
            <span>Start time</span>
            <input className="input min-w-0" type="time" value={start}
              onChange={(event) => setStart(event.target.value)} required />
          </label>
          <label className="block min-w-0 space-y-1 text-sm">
            <span>End time</span>
            <input className="input min-w-0" type="time" value={end}
              onChange={(event) => setEnd(event.target.value)} required />
          </label>
        </div>
        <label className="block space-y-1 text-sm">
          <span>Room</span>
          <select className="input" value={venueId} onChange={(event) => setVenueId(event.target.value)} required>
            {venues.map((venue) => <option key={venue.id} value={venue.id}>{venue.name}</option>)}
          </select>
        </label>
        <button className="btn btn-teal text-sm disabled:cursor-not-allowed disabled:opacity-50"
          type="submit" disabled={!changed || saving}>
          {saving ? "Saving…" : "Save session"}
        </button>
      </fieldset>
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
    </form>
  );
}

export function OrganizerOperations({ attendees, sessions, venues }: {
  attendees: OrganizerAttendee[];
  sessions: OrganizerSession[];
  venues: Venue[];
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [query, setQuery] = useState("");
  const [arrival, setArrival] = useState("all");
  const [internationalOnly, setInternationalOnly] = useState(false);
  const [savedSessions, setSavedSessions] = useState<Record<string, { sourceKey: string; session: OrganizerSession }>>({});
  const [createdSessions, setCreatedSessions] = useState<OrganizerSession[]>([]);
  const [notice, setNotice] = useState("");
  // Merge existing sessions with newly created ones, then apply saved overrides and sort
  const mergedSources = [...sessions, ...createdSessions.filter(cs => !sessions.some(s => s.id === cs.id))];
  const displaySessions = mergedSources.map(source => {
    const entry = savedSessions[source.id];
    const saved = entry?.sourceKey === sessionKey(source) ? entry.session : undefined;
    // Override only specific fields, preserve other counters
    return saved ? { ...source, title: saved.title, start: saved.start, end: saved.end, venueId: saved.venueId, venueName: saved.venueName } : source;
  }).sort((a, b) => {
    if (a.start !== b.start) return a.start.localeCompare(b.start);
    if (a.title !== b.title) return a.title.localeCompare(b.title);
    return a.id.localeCompare(b.id);
  });
  // Track pending manual check-ins to guard against duplicate synchronous clicks
  const pendingGuard = useRef(new Set<string>());
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  // Store locally acknowledged check-in timestamps until server data refreshes
  const [localCheckIns, setLocalCheckIns] = useState<Record<string, string>>({});
  // Per-attendee error messages
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  // Success/again notice for manual check-ins
  const [checkInNotice, setCheckInNotice] = useState("");
  const search = query.trim().toLocaleLowerCase();
  const mergedAttendees = attendees.map((a) => ({
    ...a,
    checkedInAt: a.checkedInAt ?? localCheckIns[a.id] ?? null,
  }));
  const filtered = mergedAttendees.filter((attendee) => {
    const matchesSearch = `${attendee.name} ${attendee.email}`.toLocaleLowerCase().includes(search);
    const isArrived = Boolean(attendee.checkedInAt);
    const matchesArrival = arrival === "all" || (arrival === "arrived"
      ? isArrived : !isArrived);
    return matchesSearch && matchesArrival && (!internationalOnly || attendee.isInternational);
  });
  const arrived = mergedAttendees.filter((attendee) => attendee.checkedInAt).length;

  function refresh() {
    startRefresh(() => router.refresh());
  }

  function onSaved(session: OrganizerSession, source: OrganizerSession) {
    setSavedSessions((previous) => ({ ...previous,
      [session.id]: { sourceKey: sessionKey(source), session },
    }));
    setNotice(`Saved ${session.title}. The updated programme is available when attendees refresh their agenda.`);
    refresh();
  }

  function onCreated(session: OrganizerSession) {
    setCreatedSessions((prev) => {
      // avoid duplicates
      if (prev.some((s) => s.id === session.id)) return prev;
      return [...prev, session];
    });
    setNotice(`Added ${session.title}. It is available in attendee agendas after refresh.`);
    refresh();
  }

  function downloadAttendees() {
    const url = URL.createObjectURL(new Blob([attendeeCsv(filtered)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "daypath-attendees.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadProgramme() {
    const url = URL.createObjectURL(new Blob([programmeCsv(displaySessions)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "daypath-programme.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleCheckIn(attendee: OrganizerAttendee) {
    const { id, name } = attendee;
    // Guard duplicate synchronous clicks before awaiting the server
    if (pendingGuard.current.has(id)) return;
    pendingGuard.current.add(id);
    setPendingIds(prev => new Set(prev).add(id));
    setRowErrors(prev => ({ ...prev, [id]: "" }));
    setCheckInNotice("");
    try {
      const response = await fetch("/api/organizer/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: id }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Check-in failed. Please try again.");
      }
      if (!data.attendee || data.attendee.id !== attendee.id) {
        throw new Error("The server did not confirm this attendee's check-in. Please refresh and try again.");
      }
      const checkedInAt = data.attendee.checkedInAt;
      if (typeof checkedInAt !== "string" || !Number.isFinite(Date.parse(checkedInAt))) {
        throw new Error("The server returned an invalid check-in time. Please refresh and try again.");
      }
      setLocalCheckIns(prev => ({ ...prev, [id]: checkedInAt }));
      setCheckInNotice(Boolean(data.already)
        ? `${name} was already checked in.`
        : `${name} checked in successfully.`);
      refresh();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Connection lost. Please try again.";
      setRowErrors(prev => ({ ...prev, [id]: message }));
    } finally {
      pendingGuard.current.delete(id);
      setPendingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  return (
    <>
      <OrganizerSection name="programme">
      <section className="panel space-y-4 p-4" aria-labelledby="programme-heading">
        <div>
          <h2 id="programme-heading" className="text-xl font-semibold">Programme manager</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Update titles, times and rooms. Sessions in the same room cannot overlap.
            Times use the event’s local timezone.
          </p>
        </div>
        {notice && <p role="status" className="text-sm text-[var(--accent-2)]">{notice}</p>}
        {displaySessions.length === 0 && <p className="text-sm text-[var(--muted)]">No sessions yet.</p>}
        <div className="flex items-center gap-2 mb-2">
          <button type="button" onClick={downloadProgramme} disabled={displaySessions.length === 0}
            className="btn btn-ghost text-sm disabled:cursor-not-allowed disabled:opacity-50">
            Export programme CSV
          </button>
        </div>
        <SessionCreator venues={venues} onCreated={onCreated} />
        {displaySessions.map((session) => {
          const source = mergedSources.find((s) => s.id === session.id) || session;
          return <SessionEditor key={sessionKey(session)}
            session={session} venues={venues} onSaved={(updated) => onSaved(updated, source)} />;
        })}
      </section>
      </OrganizerSection>
      <OrganizerSection name="attendees">
      <section className="panel space-y-4 p-4" aria-labelledby="attendees-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="attendees-heading" className="text-xl font-semibold">Attendee directory</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {arrived} arrived · {attendees.length - arrived} expected · {attendees.length} registered
            </p>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Check attendees in here when their QR code is unavailable.
            </p>
          </div>
          <button type="button" onClick={refresh} disabled={refreshing}
            className="btn btn-ghost text-sm disabled:opacity-50">
            {refreshing ? "Refreshing…" : "Refresh arrivals"}
          </button>
        </div>
        {checkInNotice && <p role="status" className="text-sm text-[var(--accent-2)]">{checkInNotice}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-sm">
            <span>Find attendee</span>
            <input type="search" className="input" placeholder="Search name or email"
              value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <label className="block space-y-1 text-sm">
            <span>Arrival status</span>
            <select className="input" value={arrival} onChange={(event) => setArrival(event.target.value)}>
              <option value="all">All attendees</option>
              <option value="arrived">Arrived</option>
              <option value="expected">Expected</option>
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={internationalOnly}
            onChange={(event) => setInternationalOnly(event.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]" />
          International guests only
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-sm text-[var(--muted)]">
            Showing {filtered.length} of {attendees.length} attendees
          </p>
          <button type="button" onClick={downloadAttendees} disabled={filtered.length === 0}
            className="btn btn-ghost text-sm disabled:cursor-not-allowed disabled:opacity-50">
            Export filtered CSV
          </button>
        </div>
        {filtered.length === 0 && <p className="text-sm text-[var(--muted)]">
          {attendees.length === 0 ? "No attendees registered yet." : "No attendees match these filters."}
        </p>}
        <ul className="space-y-3">
          {filtered.map((attendee) => (
            <li key={attendee.id} className="space-y-2 rounded-xl border border-[var(--line)] p-3 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="break-words font-semibold">{attendee.name}</h3>
                  <p className="break-all text-[var(--muted)]">{attendee.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`chip ${attendee.checkedInAt ? "active" : ""}`}>
                    {attendee.checkedInAt ? "Arrived" : "Expected"}
                  </span>
                  {!attendee.checkedInAt && (
                    <button type="button" onClick={() => handleCheckIn(attendee)}
                      disabled={pendingIds.has(attendee.id)}
                      aria-label={`Check in ${attendee.name}`}
                      className="btn btn-teal text-sm disabled:cursor-not-allowed disabled:opacity-50">
                      {pendingIds.has(attendee.id) ? "Checking in…" : "Check in"}
                    </button>
                  )}
                </div>
              </div>
              {rowErrors[attendee.id] && (
                <p role="alert" aria-label={`Check-in error for ${attendee.name}`}
                  className="text-sm text-[var(--danger)]">
                  {rowErrors[attendee.id]}
                </p>
              )}
              <p className="text-[var(--muted)]">
                {attendee.role}{attendee.isInternational ? " · International guest" : ""}
              </p>
              {attendee.checkedInAt && <p className="text-[var(--muted)]">
                Checked in: <time dateTime={attendee.checkedInAt} suppressHydrationWarning>
                  {new Date(attendee.checkedInAt).toLocaleString()}
                </time> (device local time)
              </p>}
              <p><span className="text-[var(--muted)]">Chosen sessions: </span>
                {attendee.sessionTitles.length > 0 ? attendee.sessionTitles.join(", ") : "No breakout selected"}
              </p>
            </li>
          ))}
        </ul>
      </section>
      </OrganizerSection>
    </>
  );
}
