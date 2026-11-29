'use client';

import { type EventNotice, parseEventNotice } from '@/lib/event-notice';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

type Props = { initialNotice: EventNotice | null };

const TITLE_MAX = 100;
const MESSAGE_MAX = 500;

function safeError(data: unknown): string {
  const fallback = 'Could not update the event notice. Please try again.';
  if (!data || typeof data !== 'object') return fallback;
  const value = (data as { error?: unknown }).error;
  return typeof value === 'string' && value.trim() ? value : fallback;
}

export function EventNoticeEditor({ initialNotice }: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState({
    title: initialNotice?.title ?? '',
    message: initialNotice?.message ?? '',
  });
  const [savedNotice, setSavedNotice] = useState<EventNotice | null>(initialNotice);
  const [pending, setPending] = useState<'publish' | 'clear' | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const pendingRef = useRef(false);

  async function run(kind: 'publish' | 'clear') {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(kind);
    setError('');
    setStatus('');
    try {
      const payload = kind === 'clear' ? { clear: true } : { title: draft.title, message: draft.message };
      const response = await fetch('/api/event-notice', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      let data: unknown = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }
      if (!response.ok) {
        setError(safeError(data));
        return;
      }
      if (data === null || typeof data !== 'object' || Array.isArray(data)) {
        setError(safeError(null));
        return;
      }
      if (!('notice' in data)) {
        setError(safeError(null));
        return;
      }
      const rawNotice = (data as { notice?: unknown }).notice;
      if (kind === 'publish') {
        const notice = parseEventNotice(rawNotice);
        if (notice === null) {
          setError(safeError(data));
          return;
        }
        setSavedNotice(notice);
        setDraft({ title: notice.title, message: notice.message });
        setStatus('Published event notice.');
      } else {
        if (rawNotice !== null) {
          setError(safeError(data));
          return;
        }
        setSavedNotice(null);
        setDraft({ title: '', message: '' });
        setStatus('Event notice cleared.');
      }
      router.refresh();
    } catch {
      setError(safeError(null));
    } finally {
      pendingRef.current = false;
      setPending(null);
    }
  }

  return (
    <section
      aria-labelledby="event-notice-heading"
      className="panel min-w-0 w-full rounded border border-[var(--line)] p-4 space-y-4"
    >
      <div className="min-w-0 space-y-1">
        <h2 id="event-notice-heading" className="text-sm font-medium">
          Event notice
        </h2>
        <p className="text-[var(--muted)]">
          The current notice is shared on Home and Agenda. Publishing replaces the previous notice, so no push
          notification is required.
        </p>
      </div>
      <form
        className="min-w-0 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void run('publish');
        }}
      >
        <fieldset disabled={pending !== null} className="min-w-0 space-y-4">
          <div className="min-w-0 space-y-1">
            <label htmlFor="event-notice-title" className="text-sm">
              Notice title
            </label>
            <input
              id="event-notice-title"
              required
              maxLength={TITLE_MAX}
              value={draft.title}
              onChange={(event) => setDraft((prev) => ({ ...prev, title: event.target.value }))}
              className="input min-w-0 w-full"
            />
          </div>
          <div className="min-w-0 space-y-1">
            <label htmlFor="event-notice-message" className="text-sm">
              Notice message
            </label>
            <textarea
              id="event-notice-message"
              required
              maxLength={MESSAGE_MAX}
              rows={4}
              value={draft.message}
              onChange={(event) => setDraft((prev) => ({ ...prev, message: event.target.value }))}
              className="input min-h-24 min-w-0 w-full"
            />
          </div>
          <div className="min-w-0 space-y-1">
            <span className="text-[var(--muted)]">Preview</span>
            <div className="min-w-0 whitespace-pre-line break-words">
              <p className="font-medium">{draft.title}</p>
              <p>{draft.message}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn btn-teal disabled:opacity-50" disabled={pending !== null}>
              {pending === 'publish' ? 'Publishing…' : 'Publish notice'}
            </button>
          </div>
        </fieldset>
        <button
          type="button"
          className="btn btn-ghost text-sm disabled:opacity-50"
          disabled={pending !== null || !savedNotice}
          onClick={() => void run('clear')}
        >
          {pending === 'clear' ? 'Clearing…' : 'Clear notice'}
        </button>
      </form>
      {status ? <p role="status" className="text-sm text-[var(--muted)]">{status}</p> : null}
      {error ? (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {error}
        </p>
      ) : null}
    </section>
  );
}
