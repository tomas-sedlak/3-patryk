import test from "node:test";
import assert from "node:assert/strict";

// Import functions under test. Assuming native ESM support for .ts files.
import { validateSessionCreate, programmeCsv } from "../src/lib/organizer.ts";

/** Helper to create a deep copy for immutability checks */
function deepCopy(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// ---- validateSessionCreate tests ----

test("validateSessionCreate: accepts valid input and trims title, ignores provided id", () => {
  const input = {
    id: "hostile-id",
    title: "  My Session Title  ",
    start: "09:30",
    end: "10:30",
    venueId: "room-1",
    venueName: "Room One",
    picks: 5,
    checkIns: 2,
  };
  const result = validateSessionCreate(input);
  assert.deepEqual(result, { value: { title: "My Session Title", start: "09:30", end: "10:30", venueId: "room-1" } });
});

test("validateSessionCreate: rejects non‑object, null, array, number", () => {
  for (const bad of [null, [], 42, "string"] ) {
    const res = validateSessionCreate(bad);
    assert.ok(res.error, `expected error for ${JSON.stringify(bad)}`);
  }
});

test("validateSessionCreate: rejects missing room (venueId)", () => {
  const input = { title: "Title", start: "08:00", end: "09:00", venueId: "" };
  const { error } = validateSessionCreate(input);
  assert.equal(error, "Select a session and a room.");
});

test("validateSessionCreate: rejects blank or overlong title", () => {
  const blanks = [{ title: "   ", start: "08:00", end: "09:00", venueId: "room" }];
  for (const i of blanks) {
    const { error } = validateSessionCreate(i);
    assert.equal(error, "Use a session title between 1 and 200 characters.");
  }
  const long = { title: "a".repeat(201), start: "08:00", end: "09:00", venueId: "room" };
  const { error } = validateSessionCreate(long);
  assert.equal(error, "Use a session title between 1 and 200 characters.");
});

test("validateSessionCreate: rejects malformed or out‑of‑order times", () => {
  const malformed = { title: "T", start: "8:00", end: "09:00", venueId: "room" };
  assert.ok(validateSessionCreate(malformed).error);
  const badOrder = { title: "T", start: "10:00", end: "09:00", venueId: "room" };
  assert.ok(validateSessionCreate(badOrder).error);
});

// ---- programmeCsv tests ----

// Additional validation tests for edge‑case times
test("validateSessionCreate: rejects 24:00 as end time", () => {
  const input = { title: "Late", start: "23:00", end: "24:00", venueId: "room" };
  const { error } = validateSessionCreate(input);
  assert.ok(error, "expected error for 24:00 end");
});

test("validateSessionCreate: rejects equal start and end times", () => {
  const input = { title: "Zero", start: "10:00", end: "10:00", venueId: "room" };
  const { error } = validateSessionCreate(input);
  assert.ok(error, "expected error for equal times");
});

test("programmeCsv: basic structure, BOM, CRLF, header only when empty", () => {
  const emptyCsv = programmeCsv([]);
  // Should start with UTF‑8 BOM and then header line ending with CRLF
  assert.ok(emptyCsv.startsWith("\ufeff"), "missing BOM");
  const withoutBom = emptyCsv.slice(1);
  const lines = withoutBom.split("\r\n");
  assert.equal(lines.length, 1, "only header expected");
  assert.equal(lines[0], "\"Session\",\"Start\",\"End\",\"Room\",\"Agenda picks\",\"Session check-ins\"");
});

test("programmeCsv: literal includes and ordering", () => {
  const sessions = [
    {
      id: "f1",
      title: "=1+1",
      start: "08:00",
      end: "08:30",
      venueId: "vf1",
      venueName: "Formula Room",
      picks: 5,
      checkIns: 5,
    },
    {
      id: "f2",
      title: "Simple Session",
      start: "09:00",
      end: "10:00",
      venueId: "vf2",
      venueName: "Room",
      picks: 3,
      checkIns: 1,
    },
    {
      id: "f3",
      title: "Complex \"Title\", with, commas\nand new line",
      start: "10:00",
      end: "11:00",
      venueId: "vf3",
      venueName: "Room\nTwo",
      picks: 2,
      checkIns: 0,
    },
  ];
  const originalCopy = deepCopy(sessions);
  const csv = programmeCsv(sessions);
  assert.deepEqual(sessions, originalCopy, "input array must not be mutated");

  // Verify BOM and line count (header + 3 rows)
  assert.ok(csv.startsWith("\ufeff"));
  const rows = csv.slice(1).split("\r\n");
  assert.equal(rows.length, 4);

  // Check literal fragments are present
  assert.ok(csv.includes("\"Complex \"\"Title\"\", with, commas\nand new line\""));
  assert.ok(csv.includes("\"Room\nTwo\""));
  assert.ok(csv.includes("\"'=1+1\",\"08:00\",\"08:30\",\"Formula Room\",\"5\",\"5\""));
  const idxFormula = csv.indexOf("\"'=1+1\"");
  const idxSimple = csv.indexOf("Simple Session");
  const idxComplex = csv.indexOf("Complex \"\"Title\"");
  assert.ok(idxFormula < idxSimple && idxSimple < idxComplex, "incorrect row order");
});

test("programmeCsv: deterministic ordering with identical start and title", () => {
  const sessions = [
    { id: "b", title: "Same", start: "12:00", end: "13:00", venueId: "v1", venueName: "RoomB", picks: 0, checkIns: 0 },
    { id: "a", title: "Same", start: "12:00", end: "13:00", venueId: "v2", venueName: "RoomA", picks: 0, checkIns: 0 },
  ];
  const originalCopy = deepCopy(sessions);
  const csv = programmeCsv(sessions);
  assert.deepEqual(sessions, originalCopy);
  const rows = csv.slice(1).split("\r\n");
  assert.equal(rows.length, 3);
  const idxA = csv.indexOf("RoomA");
  const idxB = csv.indexOf("RoomB");
  assert.ok(idxA < idxB, "RoomA should appear before RoomB");
});
