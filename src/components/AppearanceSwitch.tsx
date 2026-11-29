"use client";

import { useSyncExternalStore } from "react";
import { appearanceStorageKey, parseAppearance, resolveAppearance, type Appearance } from "@/lib/appearance";

let current: Appearance | undefined;
const changeEvent = "daypath-appearance-change";

function getPreference(): Appearance {
  if (current === undefined) {
    try {
      current = parseAppearance(localStorage.getItem(appearanceStorageKey));
    } catch {
      current = parseAppearance(document.documentElement.dataset.appearance);
    }
  }
  return current;
}

function applyPreference() {
  const preference = getPreference();
  const theme = resolveAppearance(preference, window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.appearance = preference;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    meta.content = theme === "dark" ? "#161617" : "#f5f5f7";
  });
}

function subscribe(notify: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const update = () => { applyPreference(); notify(); };
  const storage = (event: StorageEvent) => {
    if (event.key === appearanceStorageKey || event.key === null) {
      current = parseAppearance(event.newValue);
      update();
    }
  };
  media.addEventListener("change", update);
  window.addEventListener(changeEvent, update);
  window.addEventListener("storage", storage);
  applyPreference();
  return () => {
    media.removeEventListener("change", update);
    window.removeEventListener(changeEvent, update);
    window.removeEventListener("storage", storage);
  };
}

function setPreference(preference: Appearance) {
  current = preference;
  try { localStorage.setItem(appearanceStorageKey, preference); } catch { /* Keep the choice for this visit. */ }
  applyPreference();
  window.dispatchEvent(new Event(changeEvent));
}

export function AppearanceSwitch() {
  const preference = useSyncExternalStore(subscribe, getPreference, () => "system" as const);
  return (
    <label className="appearance-switch">
      <span>Appearance</span>
      <select aria-label="Appearance" value={preference} onChange={(event) => setPreference(parseAppearance(event.target.value))}>
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
