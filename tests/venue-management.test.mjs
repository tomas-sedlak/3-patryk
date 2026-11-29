// Auto-generated tests for venue-management functions
import test from "node:test";
import assert from "node:assert/strict";
import { validateVenueInput, duplicateVenueName } from "../src/lib/venue-management.ts";

// Helper to assert error result
function expectError(input) {
  const result = validateVenueInput(input);
  assert("error" in result, "Expected error for input");
  assert(!("value" in result), "Result should not contain value on error");
}

// ----- validateVenueInput -----
test("validateVenueInput accepts valid trimmed name and coordinates", () => {
  const input = { name: "  My Venue  ", mapX: 0, mapY: 100 };
  const { value } = validateVenueInput(input);
  assert.deepEqual(value, { name: "My Venue", mapX: 0, mapY: 100 });
});

test("validateVenueInput accepts both coordinates null", () => {
  const { value } = validateVenueInput({ name: "Venue", mapX: null, mapY: null });
  assert.deepEqual(value, { name: "Venue", mapX: null, mapY: null });
});

test("validateVenueInput accepts fractional coordinates within range", () => {
  const { value } = validateVenueInput({ name: "F", mapX: 12.5, mapY: 99.9 });
  assert.deepEqual(value, { name: "F", mapX: 12.5, mapY: 99.9 });
});

// Invalid inputs
test("validateVenueInput rejects null, array, non‑object", () => {
  expectError(null);
  expectError([1, 2]);
  expectError(42);
});

test("validateVenueInput rejects empty or whitespace name", () => {
  expectError({ name: "   ", mapX: null, mapY: null });
});

test("validateVenueInput respects name length boundaries", () => {
  const long120 = "a".repeat(120);
  const long121 = "a".repeat(121);
  // 120 chars ok
  const ok = validateVenueInput({ name: long120, mapX: null, mapY: null });
  assert.ok("value" in ok);
  // 121 chars error
  expectError({ name: long121, mapX: null, mapY: null });
});

test("validateVenueInput rejects wrong name type", () => {
  expectError({ name: 123, mapX: null, mapY: null });
});

test("validateVenueInput rejects coordinate edge cases", () => {
  const bad = [
    { name: "A", mapX: "0", mapY: "0" },
    { name: "A", mapX: undefined, mapY: undefined },
    { name: "A", mapX: 0, mapY: null },
    { name: "A", mapX: true, mapY: false },
    { name: "A", mapX: NaN, mapY: NaN },
    { name: "A", mapX: Infinity, mapY: Infinity },
    { name: "A", mapX: -1, mapY: 0 },
    { name: "A", mapX: 101, mapY: 100 },
    { name: "A", mapX: 100.1, mapY: 0 },
  ];
  for (const inp of bad) expectError(inp);
});

// ----- duplicateVenueName -----
test("duplicateVenueName finds case‑insensitive trimmed match", () => {
  const venues = [
    { id: "1", name: "Main Hall" },
    { id: "2", name: "Secondary" },
  ];
  const dup = duplicateVenueName("  main hall ", venues);
  assert.deepEqual(dup, { id: "1", name: "Main Hall" });
});

test("duplicateVenueName respects excludeId", () => {
  const venues = [
    { id: "a", name: "Room" },
    { id: "b", name: "room" },
  ];
  const dup = duplicateVenueName("room", venues, "a");
  assert.deepEqual(dup, { id: "b", name: "room" });
  const none = duplicateVenueName("room", venues, "b");
  assert.deepEqual(none, { id: "a", name: "Room" });
});

// Self‑exclude case: only one venue with matching name, excluded by its own id
test("duplicateVenueName self exclude returns undefined", () => {
  const venues = [{ id: "a", name: "Room" }];
  const result = duplicateVenueName("room", venues, "a");
  assert.equal(result, undefined);
});

test("duplicateVenueName handles unusual ids and does not mutate input", () => {
  const original = [
    { id: "__proto__", name: "Weird" },
    { id: "normal", name: "Normal" },
  ];
  const copy = JSON.parse(JSON.stringify(original));
  const dup = duplicateVenueName("weird", original);
  assert.deepEqual(dup, { id: "__proto__", name: "Weird" });
  // Ensure original array unchanged
  assert.deepEqual(original, copy);
});

test("duplicateVenueName returns undefined when no match", () => {
  const venues = [{ id: "1", name: "Alpha" }];
  const result = duplicateVenueName("Beta", venues);
  assert.equal(result, undefined);
});
