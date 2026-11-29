import test from "node:test";
import assert from "node:assert/strict";
import { canonicalAppOrigin, consumeEmailSignInToken, createEmailSignInToken, emailSignInLifetimeMs, emailVerificationUrl, hashEmailSignInToken, isOrganizerEmail, normalizeEmail, parsePendingRegistration, signInDestination, validEmailSignInToken, validateEmailSignInRequest } from "../src/lib/email-signin.ts";

test("email requests normalize identity and validate pending registration without a client role", () => {
  assert.equal(normalizeEmail("  Person@Example.com "), "person@example.com");
  const result = validateEmailSignInRequest({ mode: "register", email: " Person@Example.com ", name: "  Ada  ", isInternational: true, interests: [" AI ", "AI"] });
  assert.deepEqual(result.value, { email: "person@example.com", profile: { name: "Ada", isInternational: true, interests: ["AI"], locale: "en" } });
  assert.deepEqual(validateEmailSignInRequest({ mode: "signin", email: "person@example.com" }).value, { email: "person@example.com", profile: null });
  for (const input of [null, [], {}, { email: "bad" }, { email: "a@example.com", role: "organizer" }, { email: "a@example.com", role: "attendee" }, { demoEmail: "organizer@daypath.dev" }, { email: "a@example.com", demoEmail: null }, { mode: "register", email: "a@example.com", name: " " }, { mode: "register", email: "a@example.com", name: "Ada", interests: [1] }, { mode: "register", email: "a@example.com", name: "Ada", isInternational: "true" }]) assert.ok(validateEmailSignInRequest(input).error);
});

test("registration profile parsing rejects corrupt stored data", () => {
  assert.equal(parsePendingRegistration(null), null);
  assert.equal(parsePendingRegistration("{"), null);
  assert.equal(parsePendingRegistration('{"name":""}'), null);
  assert.deepEqual(parsePendingRegistration('{"name":"Ada","isInternational":false,"interests":[],"locale":"en"}'), { name: "Ada", isInternational: false, interests: [], locale: "en" });
});

test("canonical origin and fragment links cannot redirect to a request-supplied host", () => {
  assert.equal(canonicalAppOrigin("https://events.example.com/"), "https://events.example.com");
  assert.equal(canonicalAppOrigin("http://localhost:3100"), "http://localhost:3100");
  for (const value of [undefined, "http://events.example.com", "https://user:pass@example.com", "https://example.com/path", "https://example.com/?next=evil", "https://example.com/#token=x", "javascript:alert(1)"]) assert.equal(canonicalAppOrigin(value), null);
  const token = "a".repeat(64);
  const link = new URL(emailVerificationUrl("https://events.example.com", token));
  assert.equal(link.origin, "https://events.example.com");
  assert.equal(link.pathname, "/auth/verify");
  assert.equal(link.search, "");
  assert.equal(new URLSearchParams(link.hash.slice(1)).get("token"), token);
});

test("tokens have 256 random bits and only their SHA-256 digest is stored", async () => {
  const tokens = new Set(Array.from({ length: 100 }, () => createEmailSignInToken()));
  assert.equal(tokens.size, 100);
  for (const token of tokens) assert.equal(validEmailSignInToken(token), true);
  for (const token of [null, "", "a".repeat(63), "g".repeat(64), "A".repeat(64)]) assert.equal(validEmailSignInToken(token), false);
  const token = [...tokens][0];
  const digest = await hashEmailSignInToken(token);
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.notEqual(digest, token);
  assert.equal(await hashEmailSignInToken(token), digest);
  assert.equal(emailSignInLifetimeMs, 900000);
});

test("only a verified server allowlist can grant organizer access and redirects stay local", () => {
  assert.equal(isOrganizerEmail("Owner@Example.com", " other@example.com, owner@example.com "), true);
  assert.equal(isOrganizerEmail("owner@example.com.attacker.com", "owner@example.com"), false);
  assert.equal(isOrganizerEmail("owner@example.com", undefined), false);
  assert.equal(signInDestination("organizer"), "/organizer");
  assert.equal(signInDestination("staff"), "/staff/scan");
  assert.equal(signInDestination("speaker"), "/speaker/main");
  assert.equal(signInDestination("https://attacker.example"), "/home");
});

function storeWith(record) {
  let row = record ? { ...record } : null;
  let writes = 0;
  return {
    get row() { return row; }, get writes() { return writes; },
    async findUnique({ where }) { return row?.tokenHash === where.tokenHash ? { ...row } : null; },
    async updateMany({ where, data }) {
      writes++;
      if (!row || row.tokenHash !== where.tokenHash || row.expiresAt <= where.expiresAt.gt || row.consumedAt !== where.consumedAt) return { count: 0 };
      row = { ...row, ...data };
      return { count: 1 };
    },
  };
}

const record = { tokenHash: "hash", email: "a@example.com", pendingProfile: null, createdAt: 1000, expiresAt: 901000, consumedAt: null };
test("expired, used, missing and future-issued links cannot be consumed", async () => {
  for (const row of [null, { ...record, expiresAt: 2000 }, { ...record, consumedAt: 1500 }, { ...record, createdAt: 3000 }]) {
    const store = storeWith(row);
    assert.equal(await consumeEmailSignInToken(store, "hash", 2000), null);
    assert.equal(store.writes, 0);
  }
});

test("concurrent verification is single-use and retains request history for throttling", async () => {
  const store = storeWith(record);
  const results = await Promise.all([consumeEmailSignInToken(store, "hash", 2000), consumeEmailSignInToken(store, "hash", 2000)]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(store.row.consumedAt, 2000);
  assert.equal(store.row.createdAt, 1000);
  assert.equal(await consumeEmailSignInToken(store, "hash", 2001), null);
});
