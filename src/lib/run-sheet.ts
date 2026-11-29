import type { OrganizerSession } from "./organizer";

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function selectRunSheetSessions(
  sessions: OrganizerSession[],
  venueId: string | null,
  query: string,
): OrganizerSession[] {
  const needle = query.trim().toLowerCase();

  return sessions
    .filter((s) => venueId === null || s.venueId === venueId)
    .filter((s) => {
      if (needle === "") return true;
      const title = (s.title ?? "").toLowerCase();
      const venueName = (s.venueName ?? "").toLowerCase();
      return title.includes(needle) || venueName.includes(needle);
    })
    .slice()
    .sort(
      (a, b) =>
        a.start.localeCompare(b.start) ||
        a.title.localeCompare(b.title) ||
        a.id.localeCompare(b.id),
    );
}

export function sessionDurationMinutes(start: string, end: string): number | null {
  const startMatch = TIME_RE.exec(start);
  const endMatch = TIME_RE.exec(end);
  if (!startMatch || !endMatch) return null;

  const startMinutes = Number(startMatch[1]) * 60 + Number(startMatch[2]);
  const endMinutes = Number(endMatch[1]) * 60 + Number(endMatch[2]);
  if (endMinutes <= startMinutes) return null;

  return endMinutes - startMinutes;
}
