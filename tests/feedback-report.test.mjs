// Tests for feedback-report utilities – rewritten per specification
import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeSessionFeedback, filterFeedback } from '../src/lib/feedback-report.ts';
import { feedbackCsv } from '../src/lib/organizer.ts';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
const sessions = [
  { id: 'a', title: 'Session A' },
  { id: 'b', title: 'Session B' },
  { id: 'empty', title: 'Empty' },
];

const responses = [
  // valid feedback for session A
  { id: 'old', sessionId: 'a', rating: 1, comment: 'Room too cold', createdAt: '2027-05-12T09:00:00.000Z' },
  { id: 'new', sessionId: 'a', rating: 3, comment: 'Great talk', createdAt: '2027-05-12T10:00:00.000Z' },
  // valid feedback for session B
  { id: 'b', sessionId: 'b', rating: 2, comment: null, createdAt: '2027-05-12T11:00:00.000Z' },
  { id: 'a', sessionId: 'b', rating: 1, comment: 'room noise', createdAt: '2027-05-12T11:00:00.000Z' },
  // invalid rating – should be ignored everywhere
  { id: 'invalid', sessionId: 'empty', rating: 4, comment: 'ignore', createdAt: '2027-05-12T12:00:00.000Z' },
];

// ---------------------------------------------------------------------------
// summarizeSessionFeedback tests
// ---------------------------------------------------------------------------
test('summarizeSessionFeedback aggregates correctly', () => {
  const summary = summarizeSessionFeedback(sessions, responses);
  // order must match the sessions array
  assert.deepEqual(summary.map(s => s.sessionId), ['a', 'b', 'empty']);

  const a = summary[0];
  assert.equal(a.total, 2);
  assert.equal(a.average, 2); // (1+3)/2
  assert.equal(a.positive, 1); // rating 3
  assert.equal(a.neutral, 0);
  assert.equal(a.negative, 1); // rating 1

  const b = summary[1];
  assert.equal(b.total, 2);
  assert.equal(b.average, 1.5); // (2+1)/2
  assert.equal(b.positive, 0);
  assert.equal(b.neutral, 1); // rating 2
  assert.equal(b.negative, 1); // rating 1

  const empty = summary[2];
  assert.equal(empty.total, 0);
  assert.equal(empty.average, null);
  assert.equal(empty.positive, 0);
  assert.equal(empty.neutral, 0);
  assert.equal(empty.negative, 0);
});

// ---------------------------------------------------------------------------
// filterFeedback tests
// ---------------------------------------------------------------------------
test('filterFeedback returns all valid ids in deterministic order', () => {
  const filtered = filterFeedback(responses, { sessionId: null, rating: null, query: '' });
  const ids = filtered.map(r => r.id);
  assert.deepEqual(ids, ['a', 'b', 'new', 'old']); // ordered by newest first, ties by id
});

test('filterFeedback combined criteria session A, rating 1, query " ROOM "', () => {
  const filtered = filterFeedback(responses, { sessionId: 'a', rating: 1, query: ' ROOM ' });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'old');
});

test('filterFeedback does not match null comment when query supplied', () => {
  const filtered = filterFeedback(responses, { sessionId: null, rating: null, query: 'room' });
  // response with null comment (id 'b') must be excluded
  const hasNull = filtered.some(r => r.id === 'b');
  assert.equal(hasNull, false);
});

test('filterFeedback returns empty array when nothing matches', () => {
  const result = filterFeedback(responses, { sessionId: 'a', rating: 2, query: 'nonexistent' });
  assert.deepEqual(result, []);
});

test('filterFeedback does not mutate the original array', () => {
  const clone = structuredClone(responses);
  filterFeedback(responses, { sessionId: null, rating: null, query: '' });
  assert.deepEqual(responses, clone);
});

// ---------------------------------------------------------------------------
// feedbackCsv tests – simple and edge‑case escaping
// ---------------------------------------------------------------------------
test('feedbackCsv header includes BOM and correct column titles', () => {
  const csv = feedbackCsv([], sessions);
  assert.ok(csv.startsWith('\ufeff"Session","Rating (out of 3)","Sentiment","Comment","Submitted at (UTC)"'));
});

test('feedbackCsv escapes commas, quotes, newlines correctly', () => {
  const singleSession = [{ id: 'a', title: 'Session A' }];
  const singleResponse = [{
    id: 'r1',
    sessionId: 'a',
    rating: 2,
    comment: 'He said, "Hello"\nNew line',
    createdAt: '2027-05-12T09:00:00.000Z',
  }];
  const csv = feedbackCsv(singleResponse, singleSession);
  // Comment should be quoted, internal quote doubled, newline preserved
  assert.ok(csv.includes('"He said, ""Hello""\nNew line"'));
});

test('feedbackCsv prefixes leading = with a single quote to avoid formula injection', () => {
  const singleSession = [{ id: 'a', title: 'Session A' }];
  const response = [{
    id: 'r2',
    sessionId: 'a',
    rating: 2,
    comment: '=SUM(A1:A2)',
    createdAt: '2027-05-12T10:00:00.000Z',
  }];
  const csv = feedbackCsv(response, singleSession);
  // The comment cell should start with a single quote followed by the formula
  assert.ok(csv.includes("'\=SUM(A1:A2)"));
});
