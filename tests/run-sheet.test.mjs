import test from "node:test";
import assert from "node:assert/strict";
import { selectRunSheetSessions, sessionDurationMinutes } from "../src/lib/run-sheet.ts";
import { programmeCsv } from "../src/lib/organizer.ts";

const mk = (id, title, start, end, venueId, venueName, picks = 0, checkIns = 0) => ({
  id, title, start, end, venueId, venueName, picks, checkIns,
});

const sessions = [
  mk("s3", "Zeta Talks", "11:00", "12:00", "room-b", "Beta Hall"),
  mk("s1", "Alpha Panel", "09:00", "11:00", "room-a", "Main Stage"),
  mk("s2", "beta workshop", "09:00", "10:00", "room-b", "Beta Hall", 2, 1),
  mk("s4", "Gamma", "10:00", "11:00", "room-c", "Main Stage"),
];

test("exact venue filtering", () => {
  const out = selectRunSheetSessions(sessions, "room-b", "");
  assert.deepEqual(out.map((s) => s.id).sort(), ["s2", "s3"]);
  assert.deepEqual(selectRunSheetSessions(sessions, "room", "").map((s) => s.id), []);
  assert.deepEqual(selectRunSheetSessions(sessions, "Room-B", "").map((s) => s.id), []);
});

test("trimmed case-insensitive search over title OR room", () => {
  assert.deepEqual(selectRunSheetSessions(sessions, null, "  BETA ").map((s) => s.id), ["s2", "s3"]);
  assert.deepEqual(selectRunSheetSessions(sessions, null, "main stage").map((s) => s.id), ["s1", "s4"]);
});

test("venue and query combine with AND", () => {
  assert.deepEqual(selectRunSheetSessions(sessions, "room-b", "beta").map((s) => s.id), ["s2", "s3"]);
  assert.deepEqual(selectRunSheetSessions(sessions, "room-a", "beta").map((s) => s.id), []);
});

test("no-match and empty input", () => {
  assert.deepEqual(selectRunSheetSessions(sessions, null, "nothing-here"), []);
  assert.deepEqual(selectRunSheetSessions([], null, ""), []);
  assert.deepEqual(selectRunSheetSessions([], "room-a", "x"), []);
});

test("literal room id still treated as room when passed as venue", () => {
  const odd = [
    mk("o1", "Literal", "09:00", "10:00", "room", "Elsewhere"),
    mk("o2", "Literal", "09:00", "10:00", "other", "Elsewhere"),
  ];
  // venue filter is exact: only o1 has venueId "room"
  assert.deepEqual(selectRunSheetSessions(odd, "room", "").map((s) => s.id), ["o1"]);
  assert.deepEqual(selectRunSheetSessions(odd, "room", "literal").map((s) => s.id), ["o1"]);
});

test("order by start, then title, then id", () => {
  const out = selectRunSheetSessions(sessions, null, "");
  assert.deepEqual(out.map((s) => s.id), ["s1", "s2", "s4", "s3"]);
  const tie = [
    mk("z", "Same", "09:00", "10:00", "r", "R"),
    mk("a", "Same", "09:00", "10:00", "r", "R"),
    mk("m", "Aardvark", "09:00", "10:00", "r", "R"),
  ];
  assert.deepEqual(selectRunSheetSessions(tie, null, "").map((s) => s.id), ["m", "a", "z"]);
});

test("does not mutate input", () => {
  const snapshot = JSON.parse(JSON.stringify(sessions));
  const out = selectRunSheetSessions(sessions, null, "");
  assert.notEqual(out, sessions);
  assert.deepEqual(sessions, snapshot);
  out.reverse();
  assert.deepEqual(sessions, snapshot);
});

test("session duration valid values", () => {
  assert.equal(sessionDurationMinutes("09:00", "11:00"), 120);
  assert.equal(sessionDurationMinutes("11:00", "12:00"), 60);
  assert.equal(sessionDurationMinutes("00:00", "23:59"), 1439);
  assert.equal(sessionDurationMinutes("09:15", "10:00"), 45);
});

test("session duration invalid values", () => {
  for (const [start, end] of [
    ["24:00", "23:00"], ["9:00", "10:00"], ["09:00", "23:60"],
    ["10:00", "10:00"], ["11:00", "10:00"], ["22:00", "01:00"],
  ]) assert.equal(sessionDurationMinutes(start, end), null, `${start}-${end}`);
});

test("CSV integration includes only selected titles with quoting and single BOM", () => {
  const csv = programmeCsv(selectRunSheetSessions(sessions, "room-b", "beta"));
  assert.ok(csv.startsWith("\uFEFF"));
  assert.notEqual(csv[1], "\uFEFF");
  assert.equal(csv.split("\uFEFF").length - 1, 1);
  assert.ok(csv.includes("beta workshop"));
  assert.ok(csv.includes("Zeta Talks"));
  assert.ok(!csv.includes("Alpha Panel"));
  assert.ok(!csv.includes("Gamma"));
  const lines = csv.replace(/^\uFEFF/, "").split("\r\n");
  assert.ok(lines.length > 1);
  const selectedRow = lines.find((l) => l.includes("beta workshop"));
  assert.ok(selectedRow, "selected row present");
  assert.ok(selectedRow.includes('"2"'), "picks rendered as quoted numeric 2");
  assert.ok(selectedRow.includes('"1"'), "checkIns rendered as quoted numeric 1");
  assert.ok(!selectedRow.includes("[object Object]"));
});
