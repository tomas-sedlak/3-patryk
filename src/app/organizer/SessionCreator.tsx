'use client';
import { useState, useRef } from 'react';
import type { FormEvent } from 'react';
import type { OrganizerSession } from '@/lib/organizer';

interface SessionCreatorProps {
  venues: { id: string; name: string }[];
  onCreated: (session: OrganizerSession) => void;
}

export default function SessionCreator({ venues, onCreated }: SessionCreatorProps) {
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const [venueId, setVenueId] = useState(() => (venues[0] ? venues[0].id : ''));
  const [status, setStatus] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const guardRef = useRef(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (guardRef.current || pending) return;
    guardRef.current = true;
    setPending(true);
    setStatus(null);

    try {
      const response = await fetch('/api/organizer/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, start, end, venueId }),
      });

      const json = await response.json().catch(() => null);
      const errMsg = typeof json?.error === 'string' ? json.error : 'Could not create the session. Please retry.';
      if (!response.ok || !json?.session) {
        setStatus(errMsg);
        return;
      }

      const session = json.session as OrganizerSession;
      // robust validation
      const stringFields = [session.id, session.title, session.start, session.end, session.venueId, session.venueName];
      const stringsValid = stringFields.every((s) => typeof s === 'string' && s.trim() !== '');
      const numbersValid = Number.isFinite(session.picks) && Number.isFinite(session.checkIns);
      if (!stringsValid || !numbersValid) {
        setStatus('Invalid session data received');
        return;
      }

      onCreated(session);
      setTitle(''); // reset only title as requested
      setStatus('Session created');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setStatus(message ?? 'Unexpected error');
    } finally {
      setPending(false);
      guardRef.current = false;
    }
  };

  return (
    <details className="rounded-xl border border-[var(--line)] p-4 space-y-3">
      <summary className="text-sm font-medium cursor-pointer">Add session</summary>
      <p className="text-sm text-[var(--muted)]">New sessions are shared programme items in all attendee agendas and use the event’s timezone.</p>
      <form onSubmit={handleSubmit} className="space-y-3">
        <fieldset disabled={pending} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="title" className="block text-sm font-medium">
              New session title
            </label>
            <input
              id="title"
              type="text"
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input w-full min-w-0"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1 min-w-0">
              <label htmlFor="start" className="block text-sm font-medium">
                New session start
              </label>
              <input
                id="start"
                type="time"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="input w-full min-w-0"
                required
              />
            </div>
            <div className="space-y-1 min-w-0">
              <label htmlFor="end" className="block text-sm font-medium">
                New session end
              </label>
              <input
                id="end"
                type="time"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="input w-full min-w-0"
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="venue" className="block text-sm font-medium">
              New session room
            </label>
            {venues.length > 0 ? (
              <select
                id="venue"
                value={venueId}
                onChange={(e) => setVenueId(e.target.value)}
                className="input w-full"
                required
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-sm text-[var(--muted)]">No rooms available</p>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-teal text-sm w-full"
            disabled={pending || venues.length === 0}
          >
            {pending ? 'Creating…' : 'Create session'}
          </button>
        </fieldset>
        {status && (
          <p
            className={`text-sm ${status === 'Session created' ? 'text-[var(--accent-2)]' : 'text-[var(--danger)]'}`}
            role={status === 'Session created' ? 'status' : 'alert'}
          >
            {status}
          </p>
        )}
      </form>
    </details>
  );
}
