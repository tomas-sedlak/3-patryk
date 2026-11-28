/** A single pick of a session inside a parallel group. */
export type SessionPick = { groupKey: string; sessionId: string };

/**
 * Choose which sessions belong on an attendee's personal agenda.
 *
 * - Sessions without a `parallelGroup` are shared sessions and are always kept.
 * - For a parallel group with a pick, only the picked session is kept.
 * - For a parallel group without a pick, every option is kept (so the attendee still
 *   sees the choices and the caller can warn that a breakout pick is still needed).
 * - Picks that do not match a group of `sessions` (or whose session is not part of that
 *   group) are ignored: they must never hide a real group.
 *
 * The input order of `sessions` is preserved and neither input array is mutated.
 */
export function selectPersonalSessions<T extends { id: string; parallelGroup: string | null }>(
  sessions: T[],
  picks: SessionPick[],
): T[] {
  const sessionsByGroup = new Map<string, Set<string>>();
  for (const session of sessions) {
    const group = session.parallelGroup;
    if (!group) continue;
    const ids = sessionsByGroup.get(group);
    if (ids) ids.add(session.id);
    else sessionsByGroup.set(group, new Set([session.id]));
  }

  const chosenByGroup = new Map<string, string>();
  for (const pick of picks) {
    const groupSessions = sessionsByGroup.get(pick.groupKey);
    if (!groupSessions || !groupSessions.has(pick.sessionId)) continue;
    chosenByGroup.set(pick.groupKey, pick.sessionId);
  }

  return sessions.filter((session) => {
    if (!session.parallelGroup) return true;
    const chosen = chosenByGroup.get(session.parallelGroup);
    if (!chosen) return true;
    return session.id === chosen;
  });
}
