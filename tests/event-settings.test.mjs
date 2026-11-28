import test from "node:test";
import assert from "node:assert/strict";
import { validateEventSettings } from "../src/lib/event-settings.ts";

const valid = {
  name: "Tech Forward 2026",
  date: "2026-06-12",
  timezone: "Europe/Budapest",
  mapImage: "/maps/tech-forward.svg",
};

const withOverrides = (overrides) => ({ ...valid, ...overrides });

test("accepts a valid settings object and returns it as-is", () => {
  const result = validateEventSettings(valid);
  assert.equal(result.error, undefined);
  assert.deepEqual(result.value, valid);
});

test("trims the name and timezone but keeps date and map path untouched", () => {
  const result = validateEventSettings(
    withOverrides({ name: "   Tech Forward 2026   ", timezone: "  UTC  " }),
  );
  assert.equal(result.error, undefined);
  assert.deepEqual(result.value, {
    name: "Tech Forward 2026",
    date: "2026-06-12",
    timezone: "UTC",
    mapImage: "/maps/tech-forward.svg",
  });
});

test("name length is measured after trimming", () => {
  const longName = "a".repeat(120);
  assert.equal(validateEventSettings(withOverrides({ name: longName })).error, undefined);
  assert.equal(
    validateEventSettings(withOverrides({ name: `  ${longName}  ` })).error,
    undefined,
  );
  assert.equal(typeof validateEventSettings(withOverrides({ name: "a".repeat(121) })).error, "string");
  assert.equal(typeof validateEventSettings(withOverrides({ name: "   " })).error, "string");
  assert.equal(typeof validateEventSettings(withOverrides({ name: "" })).error, "string");
});

test("rejects non-object inputs", () => {
  for (const input of [null, undefined, "string", 42, true, [], [valid], () => valid]) {
    const result = validateEventSettings(input);
    assert.equal(typeof result.error, "string");
    assert.equal(result.value, undefined);
  }
});

test("requires every field to be a string", () => {
  for (const key of ["name", "date", "timezone", "mapImage"]) {
    for (const bad of [undefined, null, 0, 123, true, [], {}, ["/maps/a.png"]]) {
      const result = validateEventSettings(withOverrides({ [key]: bad }));
      assert.equal(typeof result.error, "string", `${key} accepted ${String(bad)}`);
      assert.equal(result.value, undefined);
    }
  }
  const { mapImage, ...missing } = valid;
  assert.equal(typeof validateEventSettings(missing).error, "string");
});

test("accepts real Gregorian dates including leap days", () => {
  for (const date of ["2026-06-12", "2024-02-29", "2000-02-29", "1900-01-01", "9999-12-31"]) {
    const result = validateEventSettings(withOverrides({ date }));
    assert.equal(result.error, undefined, date);
    assert.equal(result.value.date, date);
  }
});

test("rejects invalid, non-real or overflowing dates", () => {
  const bad = [
    "2023-02-29",
    "1900-02-29",
    "2100-02-29",
    "2026-04-31",
    "2026-13-01",
    "2026-00-10",
    "2026-01-00",
    "2026-1-01",
    "26-01-01",
    "2026/01/01",
    "2026-01-01T00:00:00Z",
    " 2026-01-01",
    "2026-01-01 ",
    "1899-12-31",
    "10000-01-01",
    "2026-02-30",
    "0000-01-01",
    "",
    "not-a-date",
  ];
  for (const date of bad) {
    const result = validateEventSettings(withOverrides({ date }));
    assert.equal(typeof result.error, "string", `accepted ${JSON.stringify(date)}`);
    assert.equal(result.value, undefined);
  }
});

test("accepts common IANA time zones", () => {
  for (const timezone of ["UTC", "Europe/Budapest", "America/New_York", "Asia/Tokyo"]) {
    const result = validateEventSettings(withOverrides({ timezone }));
    assert.equal(result.error, undefined, timezone);
    assert.equal(result.value.timezone, timezone);
  }
});

test("rejects unknown or empty time zones", () => {
  for (const timezone of [
    "",
    "   ",
    "Not/AZone",
    "Europe/Nowhere",
    "GMT+25",
    "a".repeat(101),
  ]) {
    const result = validateEventSettings(withOverrides({ timezone }));
    assert.equal(typeof result.error, "string", `accepted ${JSON.stringify(timezone)}`);
    assert.equal(result.value, undefined);
  }
  assert.equal(
    validateEventSettings(withOverrides({ timezone: "  UTC  " })).error,
    undefined,
    "timezone within the length limit after trimming is accepted",
  );
});

test("accepts local root-relative image paths with supported extensions", () => {
  for (const mapImage of [
    "/maps/tech-forward.svg",
    "/map.png",
    "/a/b/c.jpg",
    "/A/B/c.JPEG",
    "/img/venue.webp",
  ]) {
    const result = validateEventSettings(withOverrides({ mapImage }));
    assert.equal(result.error, undefined, mapImage);
    assert.equal(result.value.mapImage, mapImage);
  }
});

test("rejects dangerous or non-local map image references", () => {
  const bad = [
    "javascript:alert(1)",
    "//evil.example.com/map.png",
    "https://evil.example.com/map.png",
    "http://localhost/map.png",
    "data:image/png;base64,AAAA",
    "map.png",
    "./map.png",
    "../map.png",
    "/../secret.png",
    "/maps/../../secret.png",
    "/maps/%2e%2e/secret.png",
    "/maps/%2E%2E/secret.png",
    "/maps%2fsecret.png",
    "/maps%2Fsecret.png",
    "/maps\\secret.png",
    "/maps/../secret.png",
    "/maps/map.png?v=1",
    "/maps/map.png#frag",
    "/maps/my map.png",
    "/maps/map\t.png",
    "/maps/map.gif",
    "/maps/map.PDF",
    "/maps/map.png.exe",
    "/maps/",
    "",
    `/maps/${"a".repeat(300)}.png`,
  ];
  for (const mapImage of bad) {
    const result = validateEventSettings(withOverrides({ mapImage }));
    assert.equal(typeof result.error, "string", `accepted ${JSON.stringify(mapImage)}`);
    assert.equal(result.value, undefined);
  }
});
