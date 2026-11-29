import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const project = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const initialPath = resolve(project, "d1/migrations/0001_initial.sql");
const seedPath = resolve(project, "d1/seed-event.sql");

function sql(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Event coordinates must be finite numbers.");
    return String(value);
  }
  return `'${String(value).replaceAll("'", "''")}'`;
}

/** Only event configuration is bootstrapped. Existing rows are never overwritten. */
export function eventBootstrapSql(config) {
  for (const key of ["slug", "name", "date", "timezone", "mapImage"]) {
    if (typeof config[key] !== "string" || !config[key].trim()) throw new Error(`Event ${key} is required.`);
  }
  if (!Array.isArray(config.venues) || !Array.isArray(config.sessions)) throw new Error("Event rooms and sessions are required.");
  const eventId = `(SELECT "id" FROM "Event" WHERE "slug" = ${sql(config.slug)})`;
  const rows = [
    "-- Event-only bootstrap generated from data/event.json. No accounts, photos or slide decks.",
    "-- Safe to retry: existing event, room and session rows are preserved.",
    `INSERT INTO "Event" ("id", "slug", "name", "date", "timezone", "mapImage", "config") VALUES (${sql(`event:${config.slug}`)}, ${sql(config.slug)}, ${sql(config.name)}, ${sql(config.date)}, ${sql(config.timezone)}, ${sql(config.mapImage)}, ${sql(JSON.stringify(config))}) ON CONFLICT DO NOTHING;`,
  ];
  for (const venue of config.venues) {
    if (typeof venue.id !== "string" || !venue.id || typeof venue.name !== "string" || !venue.name.trim()) throw new Error("Every event room needs an id and name.");
    rows.push(`INSERT INTO "Venue" ("id", "eventId", "name", "mapX", "mapY") SELECT ${sql(venue.id)}, ${eventId}, ${sql(venue.name)}, ${sql(venue.mapX)}, ${sql(venue.mapY)} WHERE NOT EXISTS (SELECT 1 FROM "Venue" WHERE "id" = ${sql(venue.id)}) ON CONFLICT DO NOTHING;`);
  }
  for (const session of config.sessions) {
    if (![session.id, session.title, session.start, session.end, session.venueId].every((value) => typeof value === "string" && value.length > 0)) throw new Error("Every event session needs an id, title, times and room.");
    if (!config.venues.some((venue) => venue.id === session.venueId)) throw new Error(`Unknown room for session ${session.id}.`);
    rows.push(`INSERT INTO "Session" ("id", "eventId", "title", "start", "end", "venueId", "track", "parallelGroup", "materialsUrl") SELECT ${sql(session.id)}, ${eventId}, ${sql(session.title)}, ${sql(session.start)}, ${sql(session.end)}, ${sql(session.venueId)}, ${sql(session.track)}, ${sql(session.parallelGroup)}, ${sql(session.materialsUrl)} WHERE NOT EXISTS (SELECT 1 FROM "Session" WHERE "id" = ${sql(session.id)}) ON CONFLICT DO NOTHING;`);
  }
  return rows.join("\n\n") + "\n";
}

async function readIfPresent(path) {
  try { return await readFile(path, "utf8"); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

async function main(args) {
  if (args.some((arg) => arg !== "--write-initial")) throw new Error("Usage: node scripts/prepare-cloudflare-db.mjs [--write-initial]");
  const config = JSON.parse(await readFile(resolve(project, "data/event.json"), "utf8"));
  const seed = eventBootstrapSql(config);
  let initial;
  if (args.includes("--write-initial")) {
    const result = spawnSync(process.execPath, [
      resolve(project, "node_modules/prisma/build/index.js"), "migrate", "diff", "--from-empty",
      "--to-schema-datamodel", "prisma/schema.prisma", "--script",
    ], { cwd: project, encoding: "utf8", env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL || "file:./dev.db" } });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(result.stderr || "Could not generate the initial D1 schema.");
    const guards = await readFile(resolve(project, "prisma/migrations/20261129090000_d1_write_guards/migration.sql"), "utf8");
    initial = "-- Initial Cloudflare D1 schema. Use a new numbered migration for later changes.\n" + result.stdout.trim() + "\n\n" + guards.trim() + "\n";
    const existing = await readIfPresent(initialPath);
    if (existing !== null && existing.replaceAll("\r\n", "\n") !== initial.replaceAll("\r\n", "\n")) {
      throw new Error("The initial D1 migration already exists and differs. Add a new numbered migration instead of replacing it.");
    }
  }
  await mkdir(dirname(initialPath), { recursive: true });
  if (initial !== undefined && await readIfPresent(initialPath) === null) await writeFile(initialPath, initial, { flag: "wx" });
  await writeFile(seedPath, seed);
  console.log(initial === undefined ? "Prepared d1/seed-event.sql." : "Prepared d1/migrations/0001_initial.sql and d1/seed-event.sql.");
  console.log("No database was opened or modified. Review SQL before applying it with the Cloudflare CLI.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
