import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { eventBootstrapSql } from "../scripts/prepare-cloudflare-db.mjs";

const schema = readFileSync(new URL("../d1/migrations/0001_initial.sql", import.meta.url), "utf8");
const config = JSON.parse(readFileSync(new URL("../data/event.json", import.meta.url), "utf8"));

test("D1 initial schema and event-only bootstrap are valid SQLite with no sample accounts", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys=ON;");
    db.exec(schema);
    db.exec(eventBootstrapSql(config));
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM "Event"').get().n, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM "Venue"').get().n, config.venues.length);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM "Session"').get().n, config.sessions.length);
    for (const table of ["User", "Deck", "DeckState", "Photo", "DemoClock", "EventTask", "EmailSignInToken"])
      assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get().n, 0, `${table} must start empty`);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check;").all(), []);
  } finally { db.close(); }
});

test("bootstrap retries preserve organizer edits and do not trip duplicate/overlap guards", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(schema);
    const seed = eventBootstrapSql(config);
    db.exec(seed);
    db.prepare('UPDATE "Event" SET name = ?').run("Organizer's event");
    db.prepare('UPDATE "Venue" SET name = ? WHERE id = ?').run("Renamed room", config.venues[0].id);
    db.prepare('UPDATE "Session" SET title = ? WHERE id = ?').run("Renamed session", config.sessions[0].id);
    db.exec(seed);
    assert.equal(db.prepare('SELECT name FROM "Event"').get().name, "Organizer's event");
    assert.equal(db.prepare('SELECT name FROM "Venue" WHERE id = ?').get(config.venues[0].id).name, "Renamed room");
    assert.equal(db.prepare('SELECT title FROM "Session" WHERE id = ?').get(config.sessions[0].id).title, "Renamed session");
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM "Session"').get().n, config.sessions.length);
  } finally { db.close(); }
});

test("bootstrap quotes apostrophes and JSON without changing event content", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(schema);
    const custom = structuredClone(config);
    custom.name = "Organizers' Forum";
    custom.venues[0].name = "Speaker's Hall";
    custom.sessions[0].title = "What's next?";
    db.exec(eventBootstrapSql(custom));
    const event = db.prepare('SELECT name, config FROM "Event"').get();
    assert.equal(event.name, custom.name);
    assert.deepEqual(JSON.parse(event.config), custom);
    assert.equal(db.prepare('SELECT title FROM "Session" WHERE id = ?').get(custom.sessions[0].id).title, "What's next?");
  } finally { db.close(); }
});
