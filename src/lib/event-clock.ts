/** Current date and time in the configured event timezone, independent of server locale. */
export function getEventTime(timezone: string, instant = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(instant);
  const part = (name: Intl.DateTimeFormatPartTypes) => parts.find((value) => value.type === name)!.value;
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    time: `${part("hour")}:${part("minute")}`,
    timezone,
  };
}

export function timeToMinutes(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function selectNowNext<T extends { start: string; end: string }>(
  sessions: T[], eventDate: string, clock: { date: string; time: string },
): { current: T | null; next: T | null } {
  if (clock.date > eventDate) return { current: null, next: null };
  const ordered = [...sessions].sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
  if (clock.date < eventDate) return { current: null, next: ordered[0] ?? null };
  const now = timeToMinutes(clock.time);
  return {
    current: ordered.find((session) => now >= timeToMinutes(session.start) && now < timeToMinutes(session.end)) ?? null,
    next: ordered.find((session) => timeToMinutes(session.start) > now) ?? null,
  };
}
