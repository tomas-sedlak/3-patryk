"use client";

import { useRef, useState, useTransition } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { OrganizerVenue } from '@/lib/venue-management';

type RoomManagerProps = {
  venues: OrganizerVenue[];
  mapImage: string;
};

type DraftFields = {
  name: string;
  x: string;
  y: string;
};

type ParsedCoords =
  | { ok: true; point: { mapX: number | null; mapY: number | null } }
  | { ok: false; message: string };

function parsePosition(value: string): number | null | 'invalid' {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) return 'invalid';
  return parsed;
}

function RoomForm({
  venue,
  mapImage,
  onSaved,
}: {
  venue?: OrganizerVenue;
  mapImage: string;
  onSaved: (name: string) => void;
}) {
  const isEdit = Boolean(venue);
  const [draft, setDraft] = useState<DraftFields>({
    name: venue?.name ?? '',
    x: venue?.mapX === null || venue?.mapX === undefined ? '' : String(venue.mapX),
    y: venue?.mapY === null || venue?.mapY === undefined ? '' : String(venue.mapY),
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submittingRef = useRef(false);

  const updateField = (field: keyof DraftFields, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const validate = (): ParsedCoords => {
    const name = draft.name.trim();
    if (!name) return { ok: false, message: 'Room name is required.' };
    if (name.length > 120) return { ok: false, message: 'Room name must be 120 characters or fewer.' };
    const mapX = parsePosition(draft.x);
    const mapY = parsePosition(draft.y);
    if (mapX === 'invalid') {
      return { ok: false, message: 'Horizontal position must be a number between 0 and 100.' };
    }
    if (mapY === 'invalid') {
      return { ok: false, message: 'Vertical position must be a number between 0 and 100.' };
    }
    if ((mapX === null) !== (mapY === null)) {
      return { ok: false, message: 'Enter both positions, or leave both blank to use the map center.' };
    }
    return { ok: true, point: { mapX, mapY } };
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;
    const result = validate();
    if (!result.ok) {
      setError(result.message);
      return;
    }
    const point = result.point;
    const name = draft.name.trim();
    const payload: { name: string; mapX: number | null; mapY: number | null; id?: string } = {
      name,
      mapX: point.mapX,
      mapY: point.mapY,
    };
    if (venue) payload.id = venue.id;

    submittingRef.current = true;
    setPending(true);
    setError(null);
    try {
      const response = await fetch('/api/organizer/venues', {
        method: venue ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
            ? (data as { error: string }).error
            : 'Could not save the room. Please try again.';
        throw new Error(message);
      }
      const saved =
        data && typeof data === 'object' && 'venue' in data
          ? (data as { venue?: unknown }).venue
          : undefined;
      if (!saved || typeof saved !== 'object') {
        throw new Error('The server returned an unexpected response.');
      }
      const venueData = saved as { id?: unknown; name?: unknown; mapX?: unknown; mapY?: unknown };
      const idOk = typeof venueData.id === 'string' && venueData.id.trim() !== '';
      const nameOk = typeof venueData.name === 'string' && venueData.name.trim() !== '';
      const pairOk =
        (venueData.mapX === null && venueData.mapY === null) ||
        (typeof venueData.mapX === 'number' &&
          Number.isFinite(venueData.mapX) &&
          venueData.mapX >= 0 &&
          venueData.mapX <= 100 &&
          typeof venueData.mapY === 'number' &&
          Number.isFinite(venueData.mapY) &&
          venueData.mapY >= 0 &&
          venueData.mapY <= 100);
      if (!idOk || !nameOk || !pairOk) {
        throw new Error('The server returned an unexpected response.');
      }
      if (!venue) {
        setDraft((prev) => ({ ...prev, name: '' }));
      }
      onSaved(venueData.name as string);
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : 'Could not save the room. Please try again.');
    } finally {
      submittingRef.current = false;
      setPending(false);
    }
  };

  const xParsed = parsePosition(draft.x);
  const yParsed = parsePosition(draft.y);
  const bothBlank = xParsed === null && yParsed === null;
  const previewValid =
    (bothBlank) || (typeof xParsed === 'number' && typeof yParsed === 'number');
  const markerX = bothBlank ? 50 : typeof xParsed === 'number' ? xParsed : 50;
  const markerY = bothBlank ? 50 : typeof yParsed === 'number' ? yParsed : 50;
  const draftName = draft.name.trim() || 'Untitled room';

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <fieldset disabled={pending} className="space-y-4">
        <label className="block space-y-1">
          <span className="text-sm font-medium">{isEdit ? 'Room name' : 'New room name'}</span>
          <input
            type="text"
            name="name"
            maxLength={120}
            value={draft.name}
            onChange={(event) => updateField('name', event.target.value)}
            className="input w-full"
            required
          />
        </label>
        <div className="grid grid-cols-2 gap-3 min-w-0">
          <label className="block space-y-1 min-w-0">
            <span className="text-sm font-medium">Horizontal position</span>
            <input
              type="number"
              name="mapX"
              min={0}
              max={100}
              step="any"
              value={draft.x}
              onChange={(event) => updateField('x', event.target.value)}
              className="input w-full"
              placeholder="Optional"
            />
          </label>
          <label className="block space-y-1 min-w-0">
            <span className="text-sm font-medium">Vertical position</span>
            <input
              type="number"
              name="mapY"
              min={0}
              max={100}
              step="any"
              value={draft.y}
              onChange={(event) => updateField('y', event.target.value)}
              className="input w-full"
              placeholder="Optional"
            />
          </label>
        </div>
        {error && (
          <p role="alert" className="text-sm" style={{ color: 'var(--danger)' }}>
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-teal text-sm" disabled={pending}>
          {pending ? (isEdit ? 'Saving…' : 'Adding…') : isEdit ? 'Save room' : 'Add room'}
        </button>
      </fieldset>
      <details className="text-sm">
        <summary className="cursor-pointer">Preview map position</summary>
        <div className="mt-2 space-y-2">
          {previewValid ? (
            <div className="relative w-full" style={{ aspectRatio: '4 / 3' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mapImage} alt="Venue map preview" className="absolute inset-0 h-full w-full object-cover rounded" />
              <span
                className="absolute h-3 w-3 rounded-full"
                style={{
                  left: `${markerX}%`,
                  top: `${markerY}%`,
                  transform: 'translate(-50%, -50%)',
                  backgroundColor: 'var(--accent)',
                  outline: '2px solid white',
                }}
                aria-hidden="true"
              />
              <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-xs text-white">
                {draftName}
              </span>
            </div>
          ) : (
            <p style={{ color: 'var(--danger)' }}>Enter valid positions between 0 and 100 to preview.</p>
          )}
          <p style={{ color: 'var(--muted)' }}>
            Leave both positions blank to place the room at the map center. Sessions stay linked to the room
            when it moves.
          </p>
        </div>
      </details>
    </form>
  );
}

export function RoomManager({ venues, mapImage }: RoomManagerProps) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);

  const refreshRooms = () => {
    startTransition(() => {
      router.refresh();
    });
  };

  const handleSaved = (name: string) => {
    setNotice(`Saved room ${name}.`);
    refreshRooms();
  };

  return (
    <section className="panel space-y-4 p-4" aria-labelledby="room-manager-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="room-manager-heading" className="text-lg font-medium">
          Room manager
        </h2>
        <button
          type="button"
          className="btn btn-ghost text-sm disabled:opacity-50"
          onClick={refreshRooms}
          disabled={refreshing}
        >
          {refreshing ? 'Refreshing…' : 'Refresh rooms'}
        </button>
      </div>
      {notice && (
        <p role="status" className="text-sm" style={{ color: 'var(--muted)' }}>
          {notice}
        </p>
      )}
      <details className="rounded border p-3" style={{ borderColor: 'var(--line)' }}>
        <summary className="cursor-pointer font-medium">Add a room</summary>
        <div className="mt-3">
          <RoomForm
            key="new-room"
            mapImage={mapImage}
            onSaved={handleSaved}
          />
        </div>
      </details>
      {venues.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--muted)' }}>
          No rooms yet. Add one above to start assigning sessions.
        </p>
      ) : (
        <div className="space-y-3">
          {venues.map((venue) => {
            const coords =
              venue.mapX === null || venue.mapY === null
                ? 'Map center'
                : `${venue.mapX}, ${venue.mapY}`;
            return (
              <details
                key={`${venue.id}-${venue.name}-${venue.mapX}-${venue.mapY}`}
                className="rounded border p-3 min-w-0"
                style={{ borderColor: 'var(--line)' }}
              >
                <summary className="cursor-pointer">
                  <span className="font-medium">{venue.name}</span>
                  <span className="ml-2 text-sm" style={{ color: 'var(--muted)' }}>
                    {coords}
                  </span>
                </summary>
                <div className="mt-3">
                  <RoomForm venue={venue} mapImage={mapImage} onSaved={handleSaved} />
                </div>
              </details>
            );
          })}
        </div>
      )}
    </section>
  );
}
