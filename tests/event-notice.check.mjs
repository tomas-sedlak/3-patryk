import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";

const BASE = "http://localhost:3100";
const prisma = new PrismaClient({
  datasources: { db: { url: "file:../.perun/demo-ready.db" } },
});

const strip = (config) => {
  const copy = { ...config };
  delete copy.organizerNotice;
  return copy;
};

async function login(role) {
  const res = await fetch(`${BASE}/api/auth/magic`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ demoEmail: `${role}@daypath.dev` }),
  });
  assert.equal(res.status, 200, `login ${role} failed`);
  const cookie = res.headers.getSetCookie()[0].split(";")[0];
  assert.ok(cookie.includes("="), `login ${role} missing cookie`);
  return cookie;
}

const call = (method, path, cookie, body) =>
  fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    redirect: "follow",
  });

async function readNotice(cookie) {
  const res = await call("GET", "/api/event-notice", cookie);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "private, no-store");
  const json = await res.json();
  assert.deepEqual(Object.keys(json), ["notice"]);
  const notice = json.notice;
  assert.ok(notice);
  assert.deepEqual(Object.keys(notice).sort(), ["message", "title", "updatedAt"]);
  const ts = Date.parse(notice.updatedAt);
  assert.ok(Number.isFinite(ts));
  assert.equal(notice.updatedAt, new Date(ts).toISOString());
  return notice;
}

const event = await prisma.event.findFirstOrThrow();
const originalConfig = event.config;
const originalId = event.id;
const originalColumns = { ...event };
const sessionsBefore = await prisma.session.count();
const tasksBefore = await prisma.eventTask.count();
const originalParsed = typeof originalConfig === "string" ? JSON.parse(originalConfig) : originalConfig;

let failure = null;
try {
  const anon = await call("GET", "/api/event-notice");
  assert.equal(anon.status, 401);
  assert.equal((await call("PATCH", "/api/event-notice", undefined, { clear: true })).status, 403);
  assert.equal((await call("PATCH", "/api/event-notice", undefined, "not-json")).status, 403);

  for (const role of ["attendee", "staff", "speaker"]) {
    const cookie = await login(role);
    assert.equal((await call("PATCH", "/api/event-notice", cookie, "not-json")).status, 403);
  }

  const organizer = await login("organizer");
  const patch = (body) => call("PATCH", "/api/event-notice", organizer, body);
  assert.equal((await patch("{oops")).status, 400);
  assert.equal((await patch(null)).status, 400);
  assert.equal((await patch([])).status, 400);
  assert.equal((await patch({ title: { a: 1 }, message: "x" })).status, 400);
  assert.equal((await patch({ title: "x", message: ["a"] })).status, 400);
  assert.equal((await patch({ title: "   ", message: "hello" })).status, 400);
  assert.equal((await patch({ message: "hello" })).status, 400);
  assert.equal((await patch({ title: "hello", message: "   " })).status, 400);
  assert.equal((await patch({ title: "hello", message: "x".repeat(501) })).status, 400);
  assert.equal((await patch({ clear: "yes" })).status, 400);
  assert.equal((await patch({ clear: false })).status, 400);

  const created = await patch({
    title: "  Standup Update  ",
    message: "  Hall B opens at 9am. ",
    updatedAt: "1999-01-01T00:00:00.000Z",
    futureField: "ignored",
    extra: { deep: true },
  });
  assert.equal(created.status, 200);
  assert.equal(created.headers.get("cache-control"), "private, no-store");
  const createdJson = await created.json();
  assert.deepEqual(Object.keys(createdJson), ["notice"]);
  assert.deepEqual(Object.keys(createdJson.notice).sort(), ["message", "title", "updatedAt"]);
  assert.equal(createdJson.notice.title, "Standup Update");
  assert.equal(createdJson.notice.message, "Hall B opens at 9am.");
  assert.ok(Number.isFinite(Date.parse(createdJson.notice.updatedAt)));

  const expected = {
    title: "Standup Update",
    message: "Hall B opens at 9am.",
    updatedAt: createdJson.notice.updatedAt,
  };
  assert.deepEqual(createdJson.notice, expected);

  const attendee = await login("attendee");
  const staff = await login("staff");
  const speaker = await login("speaker");
  const guest = await login("guest");
  for (const cookie of [attendee, organizer, staff, speaker, guest]) {
    assert.deepEqual(await readNotice(cookie), expected);
  }

  const afterCreate = await prisma.event.findUniqueOrThrow({ where: { id: originalId } });
  const parsedAfter = typeof afterCreate.config === "string" ? JSON.parse(afterCreate.config) : afterCreate.config;
  assert.deepEqual(parsedAfter.organizerNotice, expected);
  assert.deepEqual(strip(parsedAfter), strip(originalParsed));
  for (const key of ["id", "name", "date", "timezone", "mapImage", "slug", "createdAt", "updatedAt"]) {
    if (key in originalColumns) assert.deepEqual(afterCreate[key], originalColumns[key], `column ${key} changed`);
  }
  assert.equal(await prisma.session.count(), sessionsBefore);
  assert.equal(await prisma.eventTask.count(), tasksBefore);

  for (const path of ["/home", "/agenda"]) {
    const page = await call("GET", path, attendee);
    assert.equal(page.status, 200, `${path} status`);
    const html = await page.text();
    assert.ok(html.includes("Standup Update"), `${path} missing title`);
    assert.ok(html.includes("Hall B opens at 9am."), `${path} missing message`);
  }

  const replacement = await patch({ title: "Second Notice", message: "New floor plan." });
  assert.equal(replacement.status, 200);
  const replacedNotice = (await replacement.json()).notice;
  assert.equal(replacedNotice.title, "Second Notice");
  assert.equal((await readNotice(attendee)).title, "Second Notice");

  const afterReplace = await prisma.event.findUniqueOrThrow({ where: { id: originalId } });
  const parsedReplace = typeof afterReplace.config === "string" ? JSON.parse(afterReplace.config) : afterReplace.config;
  assert.deepEqual(strip(parsedReplace), strip(originalParsed));

  const cleared = await patch({ clear: true });
  assert.equal(cleared.status, 200);
  assert.deepEqual(await cleared.json(), { notice: null });
  const clearedGet = await call("GET", "/api/event-notice", attendee);
  assert.equal(clearedGet.status, 200);
  assert.deepEqual(await clearedGet.json(), { notice: null });

  const afterClear = await prisma.event.findUniqueOrThrow({ where: { id: originalId } });
  const parsedClear = typeof afterClear.config === "string" ? JSON.parse(afterClear.config) : afterClear.config;
  assert.equal("organizerNotice" in parsedClear, false);
  assert.deepEqual(strip(parsedClear), strip(originalParsed));

  const clearedAgain = await patch({ clear: true });
  assert.equal(clearedAgain.status, 200);
  assert.deepEqual(await clearedAgain.json(), { notice: null });

  await prisma.event.update({ where: { id: originalId }, data: { config: "not-json" } });
  const brokenGet = await call("GET", "/api/event-notice", organizer);
  assert.equal(brokenGet.status, 409);
  const brokenPatch = await patch({ title: "nope", message: "nope" });
  assert.equal(brokenPatch.status, 409);
  const stillBroken = await prisma.event.findUniqueOrThrow({ where: { id: originalId } });
  assert.equal(stillBroken.config, "not-json");
} catch (error) {
  failure = error;
} finally {
  try {
    await prisma.event.update({ where: { id: originalId }, data: { config: originalConfig } });
    const restored = await prisma.event.findUniqueOrThrow({ where: { id: originalId } });
    assert.deepEqual(restored.config, originalConfig);
  } finally {
    await prisma.$disconnect();
  }
}

if (failure) {
  console.error(failure);
  process.exit(1);
}
console.log("PASS");
