import test from "node:test";
import assert from "node:assert/strict";
import {
  validateNoticeInput,
  parseEventNotice,
  noticeFromConfig,
} from "../src/lib/event-notice.ts";

test("validateNoticeInput trims title and message and ignores unknown fields", () => {
  assert.deepEqual(validateNoticeInput({ title: "  Hi  ", message: "  Body  ", extra: 1 }), {
    value: { clear: false, title: "Hi", message: "Body" },
  });
});

test("validateNoticeInput accepts clear: true and ignores other fields", () => {
  assert.deepEqual(validateNoticeInput({ clear: true, title: "x" }), { value: { clear: true } });
});

test("validateNoticeInput rejects non-plain-object input", () => {
  const msg = "Input must be a plain object.";
  assert.deepEqual(validateNoticeInput(null), { error: msg });
  assert.deepEqual(validateNoticeInput(undefined), { error: msg });
  assert.deepEqual(validateNoticeInput([]), { error: msg });
  assert.deepEqual(validateNoticeInput("x"), { error: msg });
  assert.deepEqual(validateNoticeInput(1), { error: msg });
});

test("validateNoticeInput rejects missing non-string or empty title/message", () => {
  assert.deepEqual(validateNoticeInput({ message: "ok" }), { error: "title must be a string." });
  assert.deepEqual(validateNoticeInput({ title: "ok" }), { error: "message must be a string." });
  assert.deepEqual(validateNoticeInput({ title: "  ", message: "ok" }), { error: "title must not be empty." });
  assert.deepEqual(validateNoticeInput({ title: "ok", message: "   " }), { error: "message must not be empty." });
  assert.deepEqual(validateNoticeInput({ title: 5, message: "ok" }), { error: "title must be a string." });
  assert.deepEqual(validateNoticeInput({ title: true, message: "ok" }), { error: "title must be a string." });
  assert.deepEqual(validateNoticeInput({ title: "ok", message: 5 }), { error: "message must be a string." });
  assert.deepEqual(validateNoticeInput({ title: "ok", message: false }), { error: "message must be a string." });
});

test("validateNoticeInput enforces length limits", () => {
  assert.deepEqual(validateNoticeInput({ title: "a".repeat(101), message: "ok" }), {
    error: "title must be at most 100 characters.",
  });
  assert.deepEqual(validateNoticeInput({ title: "ok", message: "b".repeat(501) }), {
    error: "message must be at most 500 characters.",
  });
});

test("validateNoticeInput rejects clear: false and clear: \"true\"", () => {
  const err = { error: "clear must be true when provided." };
  assert.deepEqual(validateNoticeInput({ clear: false, title: "t", message: "m" }), err);
  assert.deepEqual(validateNoticeInput({ clear: "true" }), err);
});

test("validateNoticeInput accepts boundary lengths 100 and 500", () => {
  const title = "a".repeat(100);
  const message = "b".repeat(500);
  assert.deepEqual(validateNoticeInput({ title, message }), { value: { clear: false, title, message } });
});

test("parseEventNotice returns only three keys for a valid notice", () => {
  const result = parseEventNotice({
    title: " T ",
    message: " M ",
    updatedAt: "2024-01-02T03:04:05.000Z",
    id: "ignored",
  });
  assert.deepEqual(Object.keys(result).sort(), ["message", "title", "updatedAt"]);
  assert.deepEqual(result, { title: "T", message: "M", updatedAt: "2024-01-02T03:04:05.000Z" });
});

test("parseEventNotice returns null for invalid input", () => {
  const base = { title: "t", message: "m", updatedAt: "2024-01-02T03:04:05.000Z" };
  assert.equal(parseEventNotice({ ...base, updatedAt: "not-a-date" }), null);
  assert.equal(parseEventNotice({ ...base, updatedAt: "" }), null);
  assert.equal(parseEventNotice({ ...base, updatedAt: 123 }), null);
  assert.equal(parseEventNotice({ ...base, title: 1 }), null);
  assert.equal(parseEventNotice({ ...base, message: null }), null);
  assert.equal(parseEventNotice({ ...base, title: "  " }), null);
  assert.equal(parseEventNotice({ ...base, message: "  " }), null);
  assert.equal(parseEventNotice({ ...base, title: "a".repeat(101) }), null);
  assert.equal(parseEventNotice({ ...base, message: "b".repeat(501) }), null);
  assert.equal(parseEventNotice({ title: "t" }), null);
  assert.equal(parseEventNotice("x"), null);
  assert.equal(parseEventNotice([]), null);
  assert.equal(parseEventNotice(null), null);
  assert.equal(parseEventNotice(undefined), null);
});

test("noticeFromConfig returns null for malformed or missing notice", () => {
  assert.equal(noticeFromConfig("{not json"), null);
  assert.equal(noticeFromConfig("[1,2,3]"), null);
  assert.equal(noticeFromConfig("null"), null);
  assert.equal(noticeFromConfig("{}"), null);
  assert.equal(noticeFromConfig(JSON.stringify({ organizerNotice: { title: "t" } })), null);
});

test("noticeFromConfig extracts notice without mutating config", () => {
  const config = {
    organizerNotice: { title: " T ", message: " M ", updatedAt: "2024-01-02T03:04:05.000Z" },
    other: { nested: ["a"] },
  };
  const snapshot = structuredClone(config);
  assert.deepEqual(noticeFromConfig(JSON.stringify(config)), {
    title: "T",
    message: "M",
    updatedAt: "2024-01-02T03:04:05.000Z",
  });
  assert.deepEqual(config, snapshot);
});
