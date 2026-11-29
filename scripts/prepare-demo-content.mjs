import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const project = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const quote = (value) => value == null ? "NULL" : typeof value === "number" ? String(value) : `'${String(value).replaceAll("'", "''")}'`;
const timestamp = (value) => {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) throw new Error("Invalid fixture timestamp.");
  return time;
};

export function demoContentSql(fixture, config) {
  if (fixture.metadata?.fictional !== true || fixture.metadata.eventSlug !== config.slug) throw new Error("Fixture must be fictional and match the configured event slug.");
  const sessions = new Set(config.sessions.map((session) => session.id));
  const people = new Map(fixture.attendees.map((person) => [person.id, `demo-person-${person.id}`]));
  const eventId = `(SELECT "id" FROM "Event" WHERE "slug"=${quote(config.slug)})`;
  const eventExists = `EXISTS (SELECT 1 FROM "Event" WHERE "slug"=${quote(config.slug)})`;
  const rows = ["-- Fictional presentation content. Additive import; no authentication bypass or database reset.", "-- Reserved example.com identities cannot receive real email sign-in links."];
  const insert = (table, values, condition = eventExists) => rows.push(`INSERT OR IGNORE INTO "${table}" (${Object.keys(values).map((key) => `"${key}"`).join(",")}) SELECT ${Object.values(values).map((value) => value?.raw ?? quote(value)).join(",")} WHERE ${condition};`);
  const rawEvent = { raw: eventId };
  for (const person of fixture.attendees) {
    if (!/^[^@]+@example\.com$/.test(person.email) || !["attendee", "guest"].includes(person.role)) throw new Error("Fixture attendees require reserved email addresses and participant roles.");
    const id = people.get(person.id);
    insert("User", { id, name: person.name, email: person.email, role: person.role, isInternational: person.isInternational ? 1 : 0, interests: JSON.stringify(person.interests), locale: "en" });
    const userExists = `${eventExists} AND EXISTS (SELECT 1 FROM "User" WHERE "id"=${quote(id)})`;
    if (person.arrivalStatus === "arrived") {
      insert("Ticket", { id: `demo-ticket-${person.id}`, userId: id, checkedInAt: timestamp(person.checkedInAt), tokenHash: createHash("sha256").update(`fictional-record:${person.id}`).digest("hex") }, userExists);
    }
    for (const sessionId of person.agendaSessionIds) {
      if (!sessions.has(sessionId)) throw new Error("Unknown fixture agenda session.");
      const group = config.sessions.find((session) => session.id === sessionId)?.parallelGroup;
      if (!group) throw new Error("Fixture agenda picks require a parallel group.");
      insert("AgendaPick", { id: `demo-pick-${person.id}-${sessionId}`, userId: id, sessionId, groupKey: group }, `${userExists} AND EXISTS (SELECT 1 FROM "Session" WHERE "id"=${quote(sessionId)} AND "eventId"=${eventId})`);
    }
  }
  for (const speaker of fixture.speakers) {
    insert("User", { id: `demo-person-${speaker.id}`, name: speaker.name, email: `${speaker.id}@example.com`, role: "speaker", isInternational: 0, interests: "[]", locale: "en" });
  }
  const genericTitles = { main: "Main program", b1: "Breakout room session 1", b2: "Breakout room session 2", lunch: "Lunch break" };
  for (const session of fixture.sessions) {
    if (!sessions.has(session.id)) throw new Error("Unknown fixture session.");
    if (genericTitles[session.id]) rows.push(`UPDATE "Session" SET "title"=${quote(session.title)} WHERE "id"=${quote(session.id)} AND "eventId"=${eventId} AND "title"=${quote(genericTitles[session.id])};`);
  }
  for (const task of fixture.tasks) insert("EventTask", { id: `demo-${task.id}`, eventId: rawEvent, title: task.title, owner: task.owner, phase: task.phase, status: task.status, dueDate: task.dueDate, updatedAt: timestamp(`${config.date}T06:00:00Z`) });
  for (const feedback of fixture.feedback) {
    const userId = people.get(feedback.attendeeId);
    if (!userId || !sessions.has(feedback.sessionId) || ![1, 2, 3].includes(feedback.rating)) throw new Error("Invalid fixture feedback reference.");
    insert("Feedback", { id: `demo-${feedback.id}`, userId, sessionId: feedback.sessionId, rating: feedback.rating, comment: feedback.comment, createdAt: timestamp(feedback.createdAt) }, `${eventExists} AND EXISTS (SELECT 1 FROM "User" WHERE "id"=${quote(userId)}) AND EXISTS (SELECT 1 FROM "Session" WHERE "id"=${quote(feedback.sessionId)} AND "eventId"=${eventId})`);
  }
  for (const help of fixture.helpRequests) {
    const userId = people.get(help.attendeeId);
    if (!userId) throw new Error("Unknown fixture help requester.");
    insert("HelpRequest", { id: `demo-${help.id}`, userId, message: help.message, resolved: help.resolved ? 1 : 0, createdAt: timestamp(help.createdAt) }, `${eventExists} AND EXISTS (SELECT 1 FROM "User" WHERE "id"=${quote(userId)})`);
  }
  for (const deck of fixture.decks ?? []) {
    if (!sessions.has(deck.sessionId) || !Array.isArray(deck.slides) || !deck.slides.every((slide) => /^\/demo\/slides\/keynote-[123]\.svg$/.test(slide))) throw new Error("Invalid fixture slide deck.");
    const sessionExists = `${eventExists} AND EXISTS (SELECT 1 FROM "Session" WHERE "id"=${quote(deck.sessionId)} AND "eventId"=${eventId})`;
    insert("Deck", { id: `demo-deck-${deck.sessionId}`, sessionId: deck.sessionId, title: deck.title, slides: JSON.stringify(deck.slides) }, `${sessionExists} AND NOT EXISTS (SELECT 1 FROM "Deck" WHERE "sessionId"=${quote(deck.sessionId)})`);
    rows.push(`UPDATE "Deck" SET "title"=${quote(deck.title)}, "slides"=${quote(JSON.stringify(deck.slides))} WHERE "sessionId"=${quote(deck.sessionId)} AND "slides"='[]' AND ${sessionExists};`);
    insert("DeckState", { id: `demo-deck-state-${deck.sessionId}`, sessionId: deck.sessionId, currentIndex: 0, isLive: 0, updatedAt: timestamp(`${config.date}T06:00:00Z`) }, `${sessionExists} AND NOT EXISTS (SELECT 1 FROM "DeckState" WHERE "sessionId"=${quote(deck.sessionId)})`);
  }
  rows.push(`UPDATE "Event" SET "config"=json_set("config", '$.organizerNotice', json(${quote(JSON.stringify(fixture.currentNotice))})) WHERE "slug"=${quote(config.slug)} AND json_valid("config") AND json_type("config", '$.organizerNotice') IS NULL;`);
  return rows.join("\n\n") + "\n";
}

async function main() {
  const [fixture, config] = await Promise.all(["data/demo-content.json", "data/event.json"].map(async (path) => JSON.parse(await readFile(resolve(project, path), "utf8"))));
  const sql = demoContentSql(fixture, config);
  await mkdir(resolve(project, ".perun"), { recursive: true });
  await writeFile(resolve(project, ".perun/demo-content.sql"), sql);
  console.log("Prepared .perun/demo-content.sql for review. No database was opened or modified.");
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((error) => { console.error(error.message); process.exitCode = 1; });
