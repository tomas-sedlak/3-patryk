import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { appearanceBootstrap, parseAppearance, resolveAppearance } from "../src/lib/appearance.ts";

test("appearance accepts only supported saved preferences", () => {
  for (const value of ["light", "dark", "system"]) assert.equal(parseAppearance(value), value);
  for (const value of [null, undefined, "", "DARK", "auto", {}, 1]) assert.equal(parseAppearance(value), "system");
});

test("manual appearance overrides the device, System follows it", () => {
  for (const systemDark of [false, true]) {
    assert.equal(resolveAppearance("light", systemDark), "light");
    assert.equal(resolveAppearance("dark", systemDark), "dark");
  }
  assert.equal(resolveAppearance("system", false), "light");
  assert.equal(resolveAppearance("system", true), "dark");
});

function boot(saved, systemDark, storageBlocked = false) {
  const root = { dataset: {}, style: {} };
  const meta = {};
  vm.runInNewContext(appearanceBootstrap, {
    localStorage: { getItem() { if (storageBlocked) throw new Error("Blocked"); return saved; } },
    matchMedia: () => ({ matches: systemDark }),
    document: { documentElement: root, querySelector: () => meta },
  });
  return { preference: root.dataset.appearance, theme: root.dataset.theme, colorScheme: root.style.colorScheme, chrome: meta.content };
}

test("first-paint appearance uses the saved choice before hydration", () => {
  assert.deepEqual(boot("dark", false), { preference: "dark", theme: "dark", colorScheme: "dark", chrome: "#161617" });
  assert.deepEqual(boot("light", true), { preference: "light", theme: "light", colorScheme: "light", chrome: "#f5f5f7" });
});

test("first-paint appearance falls back to the device for invalid or blocked storage", () => {
  for (const saved of [null, "garbage", "system"]) {
    assert.equal(boot(saved, true).theme, "dark");
    assert.equal(boot(saved, false).theme, "light");
  }
  assert.equal(boot("light", true, true).theme, "dark");
  assert.equal(boot("dark", false, true).theme, "light");
});
