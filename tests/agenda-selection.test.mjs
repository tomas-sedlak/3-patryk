import test from "node:test";
import assert from "node:assert/strict";
import { selectPersonalSessions } from "../src/lib/agenda-selection.ts";

// Chronological fixture: common sessions interleaved with two parallel groups.
const sessions = [
  { id: "reg", parallelGroup: null },
  { id: "a1", parallelGroup: "a" },
  { id: "b1", parallelGroup: "b" },
  { id: "keynote", parallelGroup: null },
  { id: "a2", parallelGroup: "a" },
  { id: "b2", parallelGroup: "b" },
];

const ids = (list) => list.map((s) => s.id);

test("only first group picked keeps its choice and retains every option of the other group", () => {
  const result = selectPersonalSessions(sessions, [{ groupKey: "a", sessionId: "a1" }]);
  assert.deepEqual(ids(result), ["reg", "a1", "b1", "keynote", "b2"]);
});

test("picking every group keeps only the chosen session per group", () => {
  const result = selectPersonalSessions(sessions, [
    { groupKey: "a", sessionId: "a2" },
    { groupKey: "b", sessionId: "b1" },
  ]);
  assert.deepEqual(ids(result), ["reg", "b1", "keynote", "a2"]);
});

test("no picks keeps all sessions, common and parallel", () => {
  const result = selectPersonalSessions(sessions, []);
  assert.deepEqual(ids(result), ids(sessions));
  assert.equal(result.length, sessions.length);
});

test("common sessions without a parallel group are always retained", () => {
  const withPicks = selectPersonalSessions(sessions, [
    { groupKey: "a", sessionId: "a1" },
    { groupKey: "b", sessionId: "b2" },
  ]);
  assert.deepEqual(ids(withPicks), ["reg", "a1", "keynote", "b2"]);
  const commonOnly = sessions.filter((s) => s.parallelGroup === null);
  assert.deepEqual(ids(selectPersonalSessions(commonOnly, [])), ["reg", "keynote"]);
});

test("picks for irrelevant or mismatched groups never hide a group", () => {
  // Group that does not exist in the session list.
  assert.deepEqual(
    ids(selectPersonalSessions(sessions, [{ groupKey: "zzz", sessionId: "a1" }])),
    ids(sessions),
  );
  // Session that does not belong to the named group.
  assert.deepEqual(
    ids(selectPersonalSessions(sessions, [{ groupKey: "b", sessionId: "a1" }])),
    ids(sessions),
  );
  // Unknown session id inside a real group.
  assert.deepEqual(
    ids(selectPersonalSessions(sessions, [{ groupKey: "a", sessionId: "missing" }])),
    ids(sessions),
  );
});

test("input sessions and picks are not mutated and order is preserved", () => {
  const originalSessions = sessions.map((s) => ({ ...s }));
  const picks = [{ groupKey: "a", sessionId: "a1" }];
  const originalPicks = picks.map((p) => ({ ...p }));

  const result = selectPersonalSessions(sessions, picks);

  assert.deepEqual(sessions, originalSessions);
  assert.deepEqual(picks, originalPicks);
  assert.notEqual(result, sessions);
  // Relative order of the retained sessions matches the input order.
  const retainedOrder = ids(sessions).filter((id) => ids(result).includes(id));
  assert.deepEqual(ids(result), retainedOrder);
});
