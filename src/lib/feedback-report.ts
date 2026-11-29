/*
 * Feedback reporting utilities.
 *
 * Types:
 *   FeedbackResponse   – individual feedback entry.
 *   FeedbackSession    – a session that can receive feedback.
 *   FeedbackFilters    – optional filters for querying feedback.
 */

export interface FeedbackResponse {
  id: string;
  sessionId: string;
  rating: number; // expected values: 1 (negative), 2 (neutral), 3 (positive)
  comment: string | null;
  createdAt: string; // ISO 8601 timestamp
}

export interface FeedbackSession {
  id: string;
  title: string;
}

export interface FeedbackFilters {
  sessionId: string | null;
  rating: number | null;
  query: string;
}

/**
 * Summarizes feedback per session.
 *
 * For each supplied session, the function computes:
 *   - total number of valid responses (rating 1‑3) for that session
 *   - average rating (null when there are no responses)
 *   - count of positive (rating 3), neutral (rating 2) and negative (rating 1) responses
 *
 * The order of the output follows the order of the `sessions` argument.
 */
export function summarizeSessionFeedback(
  sessions: FeedbackSession[],
  responses: FeedbackResponse[]
): Array<{
  sessionId: string;
  title: string;
  total: number;
  average: number | null;
  positive: number;
  neutral: number;
  negative: number;
}> {
  // Pre‑group valid responses by sessionId for efficient lookup.
  const validResponses = responses.filter(
    (r) => r.rating === 1 || r.rating === 2 || r.rating === 3
  );

  const grouped = new Map<string, FeedbackResponse[]>();
  for (const r of validResponses) {
    const arr = grouped.get(r.sessionId);
    if (arr) {
      arr.push(r);
    } else {
      grouped.set(r.sessionId, [r]);
    }
  }

  return sessions.map((session) => {
    const sessResponses = grouped.get(session.id) ?? [];
    const total = sessResponses.length;
    const positive = sessResponses.filter((r) => r.rating === 3).length;
    const neutral = sessResponses.filter((r) => r.rating === 2).length;
    const negative = sessResponses.filter((r) => r.rating === 1).length;
    const sum = sessResponses.reduce((acc, r) => acc + r.rating, 0);
    const average = total > 0 ? sum / total : null;
    return {
      sessionId: session.id,
      title: session.title,
      total,
      average,
      positive,
      neutral,
      negative,
    };
  });
}

/**
 * Filters a list of feedback responses according to the supplied criteria.
 *
 * - Only responses with a rating of 1, 2 or 3 are considered valid.
 * - If `filters.sessionId` is non‑null, only responses belonging to that session are kept.
 * - If `filters.rating` is non‑null, only responses with that exact rating are kept.
 * - If `filters.query` (after trimming) is non‑empty, the comment must contain the query
 *   (case‑insensitive). Null comments are treated as empty strings.
 * - The resulting array is sorted newest first by `createdAt` (ISO string descending).
 *   When timestamps are equal, `id` is used ascending to ensure deterministic order.
 */
export function filterFeedback(
  responses: FeedbackResponse[],
  filters: FeedbackFilters
): FeedbackResponse[] {
  const queryTrim = filters.query.trim().toLowerCase();
  const hasQuery = queryTrim.length > 0;

  const filtered = responses
    .filter((r) => r.rating === 1 || r.rating === 2 || r.rating === 3)
    .filter((r) => {
      if (filters.sessionId !== null && r.sessionId !== filters.sessionId) {
        return false;
      }
      if (filters.rating !== null && r.rating !== filters.rating) {
        return false;
      }
      if (hasQuery) {
        const comment = r.comment ?? '';
        return comment.toLowerCase().includes(queryTrim);
      }
      return true;
    })
    .slice() // ensure we do not mutate the original array
    .sort((a, b) => {
      if (a.createdAt > b.createdAt) return -1;
      if (a.createdAt < b.createdAt) return 1;
      // timestamps equal – fall back to id ascending for deterministic order
      return a.id.localeCompare(b.id);
    });

  return filtered;
}
