import { prisma } from "./db";

/** Returns "HH:mm" for the simulated event clock. */
export async function getDemoTimeOfDay(): Promise<string> {
  const clock = await prisma.demoClock.findUnique({ where: { id: "global" } });
  if (clock?.frozenAt) return clock.frozenAt;

  const now = new Date(Date.now() + (clock?.offsetMs ?? 0));
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function timeToMinutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function isBetween(now: string, start: string, end: string) {
  const n = timeToMinutes(now);
  return n >= timeToMinutes(start) && n < timeToMinutes(end);
}
