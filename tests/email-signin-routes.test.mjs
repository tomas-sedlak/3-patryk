import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { hashEmailSignInToken } from "../src/lib/email-signin.ts";

const moduleUrl = (source) => `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const helperUrl = new URL("../src/lib/email-signin.ts", import.meta.url).href;
const mockKey = "__daypathAuthRouteTests";
const dbModule = moduleUrl(`export const prisma = globalThis.${mockKey}.prisma;`);
const authModule = moduleUrl(`export const createSession = globalThis.${mockKey}.createSession; export const ensureTicket = globalThis.${mockKey}.ensureTicket;`);
const emailModule = moduleUrl(`export const cloudflareEmailConfig = (env, binding) => { globalThis.${mockKey}.configArgs = { env, binding }; return globalThis.${mockKey}.config; }; export const sendSignInEmail = globalThis.${mockKey}.sendSignInEmail;`);
const nextModule = moduleUrl("export const NextResponse = { json: (body, init) => Response.json(body, init) };");
const runtimeModule = moduleUrl(`export const getCloudflareEnv = async () => globalThis.${mockKey}.workerEnv;`);

const requests = [];
const sessions = [];
const tickets = [];
const users = new Map();
const memory = new DatabaseSync(":memory:");
memory.exec(await readFile(new URL("../prisma/migrations/20261129090000_email_signin/migration.sql", import.meta.url), "utf8"));
const config = { accountId: "a".repeat(32), token: "fake-token", from: "login@example.com", appOrigin: "https://events.example.com" };
globalThis[mockKey] = {
  config,
  async sendSignInEmail(_config, email, url) { requests.push({ email, token: new URLSearchParams(new URL(url).hash.slice(1)).get("token") }); },
  async createSession(id) { sessions.push(id); },
  async ensureTicket(id) { tickets.push(id); },
  prisma: {
    async $executeRaw(strings, ...values) {
      return Number(memory.prepare(strings.join("?")).run(...values).changes);
    },
    emailSignInToken: {
      async findUnique({ where }) { return memory.prepare('SELECT * FROM "EmailSignInToken" WHERE "tokenHash" = ?').get(where.tokenHash) ?? null; },
      async updateMany({ where, data }) {
        if ("consumedAt" in data) return { count: Number(memory.prepare('UPDATE "EmailSignInToken" SET "consumedAt" = ? WHERE "tokenHash" = ? AND "expiresAt" > ? AND "consumedAt" IS NULL').run(data.consumedAt, where.tokenHash, where.expiresAt.gt).changes) };
        return { count: Number(memory.prepare('UPDATE "EmailSignInToken" SET "expiresAt" = ? WHERE "tokenHash" = ?').run(data.expiresAt, where.tokenHash).changes) };
      },
      async deleteMany({ where }) { return { count: Number(memory.prepare('DELETE FROM "EmailSignInToken" WHERE "createdAt" < ?').run(where.createdAt.lt).changes) }; },
    },
    user: {
      async findUnique({ where }) { return users.get(where.email) ?? null; },
      async upsert({ where, create }) {
        if (!users.has(where.email)) users.set(where.email, { ...create, id: `user-${users.size}` });
        return users.get(where.email);
      },
      async update({ where, data }) {
        const user = [...users.values()].find((value) => value.id === where.id);
        const updated = { ...user, ...data };
        users.set(updated.email, updated);
        return updated;
      },
    },
  },
};

async function loadRoute(path) {
  const source = (await readFile(new URL(path, import.meta.url), "utf8"))
    .replace('"next/server"', JSON.stringify(nextModule))
    .replace('"@/lib/db"', JSON.stringify(dbModule))
    .replace('"@/lib/auth"', JSON.stringify(authModule))
    .replace('"@/lib/cloudflare-email"', JSON.stringify(emailModule))
    .replace('"@/lib/cloudflare-env"', JSON.stringify(runtimeModule))
    .replace('"@/lib/email-signin"', JSON.stringify(helperUrl));
  return import(moduleUrl(stripTypeScriptTypes(source)));
}
const magic = await loadRoute("../src/app/api/auth/magic/route.ts");
const verify = await loadRoute("../src/app/api/auth/verify/route.ts");
const request = (body) => new Request("https://untrusted-host.example/api/auth/magic", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const originalEnv = { SESSION_SECRET: process.env.SESSION_SECRET, TICKET_JWT_SECRET: process.env.TICKET_JWT_SECRET, ORGANIZER_EMAILS: process.env.ORGANIZER_EMAILS };
test.after(() => {
  for (const [name, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  memory.close();
  delete globalThis[mockKey];
});

test("verified-email routes issue no session before confirmation and enforce durable single-use throttling", async () => {
  process.env.SESSION_SECRET = "s".repeat(32);
  process.env.TICKET_JWT_SECRET = "t".repeat(32);
  process.env.ORGANIZER_EMAILS = "owner@example.com";
  for (const body of [{ demoEmail: "organizer@daypath.dev" }, { mode: "register", email: "x@example.com", name: "X", role: "organizer" }]) assert.equal((await magic.POST(request(body))).status, 400);

  const signup = { mode: "register", email: "new@example.com", name: "New Person", isInternational: true };
  const response = await magic.POST(request(signup));
  assert.equal(response.status, 202);
  const payload = await response.text();
  assert.ok(!payload.includes(requests[0].token));
  assert.equal(sessions.length, 0);
  assert.equal(users.size, 0);
  const row = memory.prepare('SELECT * FROM "EmailSignInToken" WHERE "email" = ?').get(signup.email);
  assert.equal(row.tokenHash, await hashEmailSignInToken(requests[0].token));
  assert.ok(!JSON.stringify(row).includes(requests[0].token));
  assert.ok(row.expiresAt - row.createdAt === 15 * 60 * 1000);
  assert.equal((await magic.POST(request(signup))).status, 202);
  assert.equal(requests.length, 1);

  const confirmation = await verify.POST(request({ token: requests[0].token }));
  assert.equal(confirmation.status, 200);
  assert.equal((await confirmation.json()).redirect, "/home");
  assert.equal(users.get(signup.email).role, "guest");
  assert.equal(sessions.length, 1);
  assert.equal(tickets.length, 1);
  assert.equal((await verify.POST(request({ token: requests[0].token }))).status, 400);
  assert.equal((await magic.POST(request(signup))).status, 202);
  assert.equal(requests.length, 1, "consumption retains the cooldown record");

  const now = Date.now();
  for (let index = 0; index < 5; index++) memory.prepare('INSERT INTO "EmailSignInToken" ("tokenHash", "email", "expiresAt", "createdAt", "consumedAt") VALUES (?, ?, ?, ?, ?)').run(`limit-${index}`, "limited@example.com", now + 900000, now - (index + 2) * 60000, now - 1000);
  assert.equal((await magic.POST(request({ mode: "signin", email: "limited@example.com" }))).status, 202);
  assert.equal(requests.length, 1, "five requests in one hour are throttled even when consumed");
});

test("verified sign-in preserves an existing role and only promotes a server-allowlisted email", async () => {
  users.set("speaker@example.com", { id: "speaker-existing", email: "speaker@example.com", name: "Original", role: "speaker", interests: '["AI"]' });
  assert.equal((await magic.POST(request({ mode: "register", email: "speaker@example.com", name: "Changed", isInternational: true }))).status, 202);
  let response = await verify.POST(request({ token: requests.at(-1).token }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).redirect, "/speaker/main");
  assert.equal(users.get("speaker@example.com").name, "Original");
  assert.equal(users.get("speaker@example.com").role, "speaker");

  users.set("owner@example.com", { id: "owner-existing", email: "owner@example.com", name: "Owner", role: "attendee" });
  await magic.POST(request({ mode: "signin", email: "owner@example.com" }));
  response = await verify.POST(request({ token: requests.at(-1).token }));
  assert.equal((await response.json()).redirect, "/organizer");
  assert.equal(users.get("owner@example.com").role, "organizer");

  await magic.POST(request({ mode: "signin", email: "missing@example.com" }));
  response = await verify.POST(request({ token: requests.at(-1).token }));
  assert.equal(response.status, 400);
  assert.equal(users.has("missing@example.com"), false);
});

test("unconfigured email and malformed links fail closed without creating sessions", async () => {
  const before = sessions.length;
  globalThis[mockKey].config = null;
  assert.equal((await magic.POST(request({ mode: "signin", email: "nobody@example.com" }))).status, 503);
  assert.equal((await verify.POST(request({ token: "bad" }))).status, 400);
  delete process.env.SESSION_SECRET;
  assert.equal((await verify.POST(request({ token: "a".repeat(64) }))).status, 503);
  assert.equal(sessions.length, before);
});

test("email request passes native Worker binding and canonical Worker vars to the sender", async () => {
  const binding = { async send() { throw Error("This mock must not send real email."); } };
  globalThis[mockKey].workerEnv = { EMAIL: binding, APP_URL: "https://worker.example.com", CLOUDFLARE_EMAIL_FROM: "login@worker.example.com" };
  globalThis[mockKey].config = { ...config, appOrigin: "https://worker.example.com", from: "login@worker.example.com", binding };
  const response = await magic.POST(request({ mode: "signin", email: "native@example.com" }));
  assert.equal(response.status, 202);
  assert.equal(globalThis[mockKey].configArgs.binding, binding);
  assert.equal(globalThis[mockKey].configArgs.env.APP_URL, "https://worker.example.com");
  assert.equal(globalThis[mockKey].configArgs.env.CLOUDFLARE_EMAIL_FROM, "login@worker.example.com");
  assert.equal(requests.at(-1).email, "native@example.com");
});
