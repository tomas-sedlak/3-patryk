'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { OrganizerSession } from '@/lib/organizer';
import type { EventNotice } from '@/lib/event-notice';
import { selectRunSheetSessions, sessionDurationMinutes } from '@/lib/run-sheet';
import { programmeCsv } from '@/lib/organizer';
import './run-sheet.css';

type Props = {
  event: { name: string; date: string; timezone: string };
  venues: { id: string; name: string }[];
  sessions: OrganizerSession[];
  notice: EventNotice | null;
  generatedAt: string;
};

function formatTime(value: string | null | undefined): string {
  return value ? value : '—';
}

function formatDuration(session: OrganizerSession): string {
  const minutes = sessionDurationMinutes(session.start, session.end);
  return minutes === null ? '—' : `${minutes} min`;
}

export function RunSheet({ event, venues, sessions, notice, generatedAt }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [room, setRoom] = useState('all');
  const [search, setSearch] = useState('');

  const selectedVenueId = room.startsWith('room:') ? room.slice('room:'.length) : null;
  const selectedVenue = selectedVenueId ? venues.find((v) => v.id === selectedVenueId) : undefined;

  const visible = useMemo(
    () => selectRunSheetSessions(sessions, selectedVenueId, search),
    [sessions, selectedVenueId, search],
  );

  const generatedLabel = useMemo(() => {
    const parsed = new Date(generatedAt);
    return Number.isNaN(parsed.getTime()) ? generatedAt : parsed.toISOString();
  }, [generatedAt]);

  function resetFilters() {
    setRoom('all');
    setSearch('');
  }

  function refresh() {
    startTransition(() => router.refresh());
  }

  function print() {
    window.print();
  }

  function exportCsv() {
    const csv = programmeCsv(visible);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'daypath-run-sheet.csv';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <main className="daypath-run-sheet">
      <h1 className="display text-3xl font-bold">{event.name}</h1>
      <p className="text-sm text-[var(--muted)]">
        Run sheet — <span>{event.date}</span> · <span>{event.timezone}</span>
      </p>

      <div className="daypath-run-sheet-controls">
        <Link href="/organizer" className="btn btn-ghost text-sm">
          Back to control room
        </Link>
        <button
          type="button"
          className="btn btn-ghost text-sm"
          onClick={refresh}
          disabled={isPending}
        >
          Refresh programme
        </button>
        <button
          type="button"
          className="btn btn-ghost text-sm"
          onClick={print}
          disabled={visible.length === 0}
        >
          Print run sheet
        </button>
        <button
          type="button"
          className="btn btn-teal text-sm"
          onClick={exportCsv}
          disabled={visible.length === 0}
        >
          Export run sheet CSV
        </button>

        <div className="form-controls grid gap-3 sm:grid-cols-2 w-full">
          <label htmlFor="run-sheet-room">Run sheet room</label>
          <select
            id="run-sheet-room"
            name="room"
            className="input"
            value={room}
            onChange={(e) => setRoom(e.target.value)}
          >
            <option value="all">All rooms</option>
            {venues.map((venue) => (
              <option key={venue.id} value={`room:${venue.id}`}>
                {venue.name}
              </option>
            ))}
            {selectedVenueId && !selectedVenue ? (
              <option value={room}>Unavailable room</option>
            ) : null}
          </select>

          <label htmlFor="run-sheet-search">Find sessions</label>
          <input
            id="run-sheet-search"
            name="search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input"
          />

          <button type="button" className="btn btn-ghost text-sm" onClick={resetFilters}>
            Clear run sheet filters
          </button>
        </div>
      </div>

      <p className="text-sm text-[var(--muted)]">
        {selectedVenue ? selectedVenue.name : selectedVenueId ? 'Unavailable room' : 'All rooms'}
        {search.trim() ? ` · Search: “${search.trim()}”` : ''}
      </p>
      <p className="text-sm text-[var(--muted)]">
        Snapshot generated {generatedLabel} (UTC). Printed instructions are copies of this snapshot —
        check the live programme for updates.
      </p>
      <p role="status" className="text-sm text-[var(--muted)]">
        Showing {visible.length} of {sessions.length} sessions
      </p>

      {notice ? (
        <section className="daypath-run-sheet-notice">
          <h2>Current event notice</h2>
          <h3>{notice.title}</h3>
          <p style={{ whiteSpace: 'pre-line' }}>{notice.message}</p>
        </section>
      ) : null}

      <div className="overflow-x-auto">
        {visible.length === 0 ? (
          <p>No sessions match these filters. Clear the filters to see the full run sheet.</p>
        ) : (
          <table className="daypath-run-sheet-table">
            <caption>Programme</caption>
            <thead>
              <tr>
                <th scope="col">Session</th>
                <th scope="col">Time</th>
                <th scope="col">Duration</th>
                <th scope="col">Room</th>
                <th scope="col">Agenda picks</th>
                <th scope="col">Check-ins</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((session) => (
                <tr key={session.id}>
                  <th scope="row">{session.title}</th>
                  <td>
                    {formatTime(session.start)}–{formatTime(session.end)}
                  </td>
                  <td>{formatDuration(session)}</td>
                  <td>{session.venueName ?? '—'}</td>
                  <td>{session.picks ?? '—'}</td>
                  <td>{session.checkIns ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
