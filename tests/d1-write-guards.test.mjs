import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { hasDatabaseConstraint } from "../src/lib/database-constraints.ts";

const guards = readFileSync(new URL("../prisma/migrations/20261129090000_d1_write_guards/migration.sql", import.meta.url), "utf8");

function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE "Venue" (id TEXT PRIMARY KEY, eventId TEXT, name TEXT);
    CREATE TABLE "Session" (id TEXT PRIMARY KEY, eventId TEXT, venueId TEXT, start TEXT, end TEXT);
    CREATE TABLE "Event" (id TEXT PRIMARY KEY, name TEXT, config TEXT);
  `);
  db.exec(guards);
  return db;
}

function insertSession(db, id, room, start, end, event = "event-a") {
  db.prepare('INSERT INTO "Session" (id,eventId,venueId,start,end) VALUES (?,?,?,?,?)').run(id, event, room, start, end);
}

test("atomic session guard rejects overlap even after two callers saw an empty programme", () => {
  const db = fixture();
  try {
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM "Session"').get().count, 0);
    insertSession(db, "first", "hall", "09:00", "11:00");
    assert.throws(() => insertSession(db, "racing", "hall", "10:00", "12:00"), /daypath_session_overlap/);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM "Session"').get().count, 1);
  } finally { db.close(); }
});

test("session guard allows adjacent bookings, other rooms and other events", () => {
  const db = fixture();
  try {
    insertSession(db, "first", "hall", "09:00", "11:00");
    insertSession(db, "adjacent", "hall", "11:00", "12:00");
    insertSession(db, "parallel", "other", "09:30", "10:30");
    insertSession(db, "different-event", "hall", "09:30", "10:30", "event-b");
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM "Session"').get().count, 4);
  } finally { db.close(); }
});

test("session updates exclude the same row and reject conflicting time or room changes", () => {
  const db = fixture();
  try {
    insertSession(db, "first", "hall", "09:00", "11:00");
    insertSession(db, "second", "hall", "11:00", "12:00");
    insertSession(db, "parallel", "other", "09:30", "10:30");
    db.prepare('UPDATE "Session" SET start = ?, end = ? WHERE id = ?').run("09:15", "10:45", "first");
    assert.throws(() => db.prepare('UPDATE "Session" SET start = ? WHERE id = ?').run("10:30", "second"), /daypath_session_overlap/);
    assert.throws(() => db.prepare('UPDATE "Session" SET venueId = ? WHERE id = ?').run("hall", "parallel"), /daypath_session_overlap/);
    assert.equal(db.prepare('SELECT start FROM "Session" WHERE id = ?').get("second").start, "11:00");
  } finally { db.close(); }
});

test("venue guard rejects trimmed case-insensitive duplicates within an event", () => {
  const db = fixture();
  try {
    const insert = db.prepare('INSERT INTO "Venue" (id,eventId,name) VALUES (?,?,?)');
    insert.run("a", "event-a", "Congress Hall");
    assert.throws(() => insert.run("b", "event-a", "  cOnGrEsS hAlL  "), /daypath_venue_name_conflict/);
    insert.run("c", "event-b", "Congress Hall");
    insert.run("d", "event-a", "Breakout");
    db.prepare('UPDATE "Venue" SET name = ? WHERE id = ?').run(" CONGRESS HALL ", "a");
    assert.throws(() => db.prepare('UPDATE "Venue" SET name = ? WHERE id = ?').run("Congress Hall", "d"), /daypath_venue_name_conflict/);
    assert.throws(() => db.prepare('UPDATE "Venue" SET eventId = ? WHERE id = ?').run("event-a", "c"), /daypath_venue_name_conflict/);
  } finally { db.close(); }
});

test("configuration compare-and-swap preserves a concurrent notice and row fields", () => {
  const db = fixture();
  try {
    const original = JSON.stringify({ name: "Conference", custom: "preserved" });
    db.prepare('INSERT INTO "Event" VALUES (?,?,?)').run("event", "Conference", original);
    const noticeConfig = JSON.stringify({ name: "Conference", custom: "preserved", organizerNotice: { title: "Update" } });
    const save = db.prepare('UPDATE "Event" SET name = ?, config = ? WHERE id = ? AND config = ?');
    assert.equal(save.run("Conference", noticeConfig, "event", original).changes, 1);
    assert.equal(save.run("Renamed", JSON.stringify({ name: "Renamed" }), "event", original).changes, 0);
    const row = db.prepare('SELECT * FROM "Event" WHERE id = ?').get("event");
    assert.equal(row.name, "Conference");
    assert.deepEqual(JSON.parse(row.config), JSON.parse(noticeConfig));
  } finally { db.close(); }
});

test("trigger errors are recognized through D1/Prisma metadata without matching unrelated failures", () => {
  assert.equal(hasDatabaseConstraint(new Error("daypath_session_overlap"), "daypath_session_overlap"), true);
  assert.equal(hasDatabaseConstraint({ meta: { driverAdapterError: { cause: { message: "D1_ERROR: daypath_venue_name_conflict: SQLITE_CONSTRAINT" } } } }, "daypath_venue_name_conflict"), true);
  const wrapped = new Error("Database query failed", { cause: new Error("daypath_session_overlap") });
  assert.equal(hasDatabaseConstraint(wrapped, "daypath_session_overlap"), true);
  assert.equal(hasDatabaseConstraint(new Error("Network error"), "daypath_session_overlap"), false);
  const circular = {}; circular.cause = circular;
  assert.equal(hasDatabaseConstraint(circular, "daypath_session_overlap"), false);
});
