import { prisma } from "./db";
import type { EventConfig } from "./types";
import { getDemoTimeOfDay, isBetween, timeToMinutes } from "./demo-clock";

export async function getEvent() {
  const event = await prisma.event.findFirst({
    include: {
      venues: true,
      sessions: { include: { venue: true }, orderBy: { start: "asc" } },
    },
  });
  if (!event) throw new Error("No event seeded");
  return event;
}

export async function getEventConfig(): Promise<EventConfig> {
  const event = await prisma.event.findFirst();
  if (!event) throw new Error("No event seeded");
  return JSON.parse(event.config) as EventConfig;
}

export type SessionWithVenue = Awaited<ReturnType<typeof getEvent>>["sessions"][number];

export async function getPersonalAgenda(userId: string) {
  const event = await getEvent();
  const picks = await prisma.agendaPick.findMany({ where: { userId } });
  const pickIds = new Set(picks.map((p) => p.sessionId));

  const personal = event.sessions.filter((s) => {
    if (!s.parallelGroup) return true;
    if (pickIds.size === 0) return true; // show all until picked
    return pickIds.has(s.id);
  });

  return { event, sessions: personal, picks };
}

export async function getNowNext(userId: string) {
  const now = await getDemoTimeOfDay();
  const { sessions } = await getPersonalAgenda(userId);

  // If parallel picks missing, exclude parallel sessions from now/next except showing need-to-pick
  const picks = await prisma.agendaPick.findMany({ where: { userId } });
  const pickByGroup = new Map(picks.map((p) => [p.groupKey, p.sessionId]));

  const resolved = sessions.filter((s) => {
    if (!s.parallelGroup) return true;
    const chosen = pickByGroup.get(s.parallelGroup);
    if (!chosen) return false;
    return s.id === chosen;
  });

  const current = resolved.find((s) => isBetween(now, s.start, s.end)) ?? null;
  const upcoming = resolved
    .filter((s) => timeToMinutes(s.start) > timeToMinutes(now))
    .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

  const needsBreakoutPick = eventHasUnpickedParallel(resolved, pickByGroup, sessions);

  return {
    now,
    current,
    next: upcoming[0] ?? null,
    needsBreakoutPick,
  };
}

function eventHasUnpickedParallel(
  _resolved: SessionWithVenue[],
  pickByGroup: Map<string, string>,
  all: SessionWithVenue[],
) {
  const groups = new Set(
    all.map((s) => s.parallelGroup).filter((g): g is string => Boolean(g)),
  );
  for (const g of groups) {
    if (!pickByGroup.has(g)) return true;
  }
  return false;
}
