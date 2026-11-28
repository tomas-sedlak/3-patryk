"use client";

import { useEffect, useState } from "react";

export function InstallHint() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // @ts-expect-error iOS
      window.navigator.standalone === true;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    if (isIOS && !standalone) setShow(true);
  }, []);

  if (!show) return null;

  return (
    <div className="panel mb-4 border-[rgba(255,176,32,0.35)] p-4 text-sm text-[var(--warn)]">
      On iPhone, tap Share → <strong>Add to Home Screen</strong> to enable Web Push alerts.
      <button className="ml-3 underline" onClick={() => setShow(false)}>
        Dismiss
      </button>
    </div>
  );
}
