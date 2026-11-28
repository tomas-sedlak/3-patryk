import test from "node:test";
import assert from "node:assert/strict";
import { validateSessionEdit, roomClashes, attendeeCsv } from "../src/lib/organizer.ts";

const edit = { id: "b1", title: "Breakout", start: "11:00", end: "12:00", venueId: "hall" };

test("session edits validate titles, strict clock times, and same-day duration", () => {
  assert.equal(validateSessionEdit({ ...edit, title: "  Breakout  " }).value.title, "Breakout");
  for (const invalid of [null, [], {}, { ...edit, title: " " }, { ...edit, title: "x".repeat(201) },
    { ...edit, start: "9:00" }, { ...edit, start: "24:00" }, { ...edit, end: "12:60" },
    { ...edit, start: "12:00" }, { ...edit, end: "10:59" }, { ...edit, venueId: 1 }]) {
    assert.ok(validateSessionEdit(invalid).error);
  }
});

test("room clashes include partial overlap and containment but allow adjacent and parallel rooms", () => {
  const session = (id, start, end, venueId = "hall") => ({ id, start, end, venueId, title: id });
  const sessions = [
    session("b1", "11:00", "12:00"),
    session("before", "10:00", "11:00"),
    session("after", "12:00", "13:00"),
    session("other-room", "11:00", "12:00", "other"),
    session("partial", "10:30", "11:30"),
    session("inside", "11:15", "11:45"),
    session("contains", "10:00", "13:00"),
  ];
  assert.deepEqual(roomClashes(edit, sessions).map((s) => s.id), ["partial", "inside", "contains"]);
});

test("attendee CSV quotes punctuation and neutralizes spreadsheet formulas", () => {
  const attendee = {
    id: "a", name: 'Alex, "Guest"', email: "alex@example.com", role: "guest",
    isInternational: true, checkedInAt: null, sessionTitles: ["First\nSecond"],
  };
  const csv = attendeeCsv([attendee]);
  assert.ok(csv.startsWith("\ufeff"));
  assert.ok(csv.includes('"Alex, ""Guest"""'));
  assert.ok(csv.includes('"Expected"'));
  assert.ok(csv.includes('"First\nSecond"'));
  for (const name of ["=1+1", "+SUM(A1)", "-1+1", "@SUM(A1)", "  =1+1", "\tformula"]) {
    assert.ok(attendeeCsv([{ ...attendee, name }]).includes(`"'${name}"`));
  }
  assert.ok(attendeeCsv([{ ...attendee, checkedInAt: "2027-05-12T07:00:00.000Z" }]).includes('"Arrived"'));
  assert.equal(attendeeCsv([]).split("\r\n").length, 1);
});
