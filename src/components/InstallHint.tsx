"use client";

import { useState, useSyncExternalStore } from "react";

function subscribeToDisplayMode(onChange: () => void) {
  const displayMode = window.matchMedia("(display-mode: standalone)");
  displayMode.addEventListener("change", onChange);
  return () => displayMode.removeEventListener("change", onChange);
}

function needsInstallHint() {
  const standalone = window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !standalone;
}

const serverHint = () => false;

export function InstallHint() {
  const eligible = useSyncExternalStore(subscribeToDisplayMode, needsInstallHint, serverHint);
  const [dismissed, setDismissed] = useState(false);

  if (!eligible || dismissed) return null;

  return (
    <div className="panel mb-4 border-[var(--line)] p-4 text-sm text-[var(--warn)]">
      On iPhone, tap Share → <strong>Add to Home Screen</strong> to enable Web Push alerts.
      <button className="ml-3 underline" onClick={() => setDismissed(true)}>
        Dismiss
      </button>
    </div>
  );
}
