import test from "node:test";
import assert from "node:assert/strict";
import { organizerSection, organizerSections } from "../src/lib/organizer-sections.ts";

test("organizer section links resolve every supported workspace destination", () => {
  assert.equal(new Set(organizerSections.map(({ id }) => id)).size, 8);
  for (const { id } of organizerSections) assert.equal(organizerSection(id), id);
});

test("missing and unsupported organizer destinations fall back to overview", () => {
  for (const value of [undefined, null, "", "invalid", "Planning", "__proto__", "/attendees"])
    assert.equal(organizerSection(value), "overview");
});
