import test from "node:test";
import assert from "node:assert/strict";
import { getEventTime, selectNowNext } from "../src/lib/event-clock.ts";

test("event time uses the configured timezone and local calendar date", () => {
  const instant = new Date("2027-05-11T23:30:00Z");
  assert.deepEqual(getEventTime("Europe/Berlin", instant), { date: "2027-05-12", time: "01:30", timezone: "Europe/Berlin" });
  assert.deepEqual(getEventTime("America/New_York", instant), { date: "2027-05-11", time: "19:30", timezone: "America/New_York" });
});

test("event time handles daylight saving transitions and midnight", () => {
  assert.equal(getEventTime("Europe/Berlin", new Date("2027-03-28T00:30:00Z")).time, "01:30");
  assert.equal(getEventTime("Europe/Berlin", new Date("2027-03-28T01:30:00Z")).time, "03:30");
  assert.equal(getEventTime("UTC", new Date("2027-05-12T00:00:00Z")).time, "00:00");
});

const sessions = [
  { id: "later", start: "11:00", end: "12:00" },
  { id: "first", start: "09:00", end: "11:00" },
];
const eventDate = "2027-05-12";

test("before the event, next is the first session regardless of today's time", () => {
  assert.deepEqual(selectNowNext(sessions, eventDate, { date: "2027-05-11", time: "23:59" }), { current: null, next: sessions[1] });
});

test("on the event date, session boundaries are start-inclusive and end-exclusive", () => {
  assert.deepEqual(selectNowNext(sessions, eventDate, { date: eventDate, time: "09:00" }), { current: sessions[1], next: sessions[0] });
  assert.deepEqual(selectNowNext(sessions, eventDate, { date: eventDate, time: "11:00" }), { current: sessions[0], next: null });
  assert.deepEqual(selectNowNext(sessions, eventDate, { date: eventDate, time: "12:00" }), { current: null, next: null });
});

test("after the event, no sessions are shown as current or next", () => {
  assert.deepEqual(selectNowNext(sessions, eventDate, { date: "2027-05-13", time: "09:30" }), { current: null, next: null });
});

test("empty programmes remain empty and sorting does not mutate the input", () => {
  assert.deepEqual(selectNowNext([], eventDate, { date: eventDate, time: "09:30" }), { current: null, next: null });
  const before = structuredClone(sessions);
  selectNowNext(sessions, eventDate, { date: eventDate, time: "09:30" });
  assert.deepEqual(sessions, before);
});
