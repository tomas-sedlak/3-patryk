"use client";

import { useEffect, useRef, useState } from "react";

export function Scanner({ canEntrance }: { canEntrance: boolean }) {
  const [manual, setManual] = useState("");
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");
  const [cameraError, setCameraError] = useState("");
  const regionId = "qr-reader";
  const started = useRef(false);

  useEffect(() => {
    let scanner: { stop: () => Promise<void>; clear?: () => void } | null = null;
    let alive = true;

    async function start() {
      if (started.current) return;
      started.current = true;
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        const html5 = new Html5Qrcode(regionId);
        scanner = html5;
        await html5.start(
          { facingMode: "environment" },
          { fps: 8, qrbox: { width: 240, height: 240 } },
          async (decoded) => {
            await handleToken(decoded);
          },
          () => {},
        );
      } catch {
        if (alive) setCameraError("Camera unavailable — paste a token below.");
      }
    }

    start();
    return () => {
      alive = false;
      scanner?.stop().catch(() => {});
      scanner?.clear?.();
    };
  }, []);

  async function handleToken(token: string) {
    setError("");
    const res = await fetch("/api/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Scan failed");
      setResult(null);
      return;
    }
    setResult(data);
  }

  return (
    <div className="space-y-4">
      <div className="panel overflow-hidden p-3">
        <div id={regionId} className="overflow-hidden rounded-xl" />
        {cameraError && <p className="mt-2 text-sm text-[var(--warn)]">{cameraError}</p>}
      </div>

      <div className="panel space-y-3 p-4">
        <p className="text-sm text-[var(--muted)]">Paste token (demo / fallback)</p>
        <textarea
          className="input min-h-20 font-mono text-xs"
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          placeholder="eyJ..."
        />
        <button className="btn btn-primary w-full" onClick={() => handleToken(manual.trim())}>
          Validate
        </button>
        {!canEntrance && (
          <p className="text-xs text-[var(--muted)]">
            You’re not staff — entrance scans may be blocked; handshake/room still work.
          </p>
        )}
      </div>

      {error && <p className="text-[var(--danger)]">{error}</p>}

      {result && (
        <div className="panel border-[rgba(184,242,74,0.45)] p-5">
          <p className="text-sm uppercase tracking-[0.2em] text-[var(--accent)]">Success</p>
          {result.type === "entrance" && (
            <div className="mt-2">
              <p className="display text-2xl font-bold">
                {(result.attendee as { name: string }).name}
              </p>
              {(result.attendee as { isInternational?: boolean }).isInternational && (
                <p className="mt-1 text-[var(--accent-2)]">International guest — welcome!</p>
              )}
              {Boolean(result.already) && (
                <p className="mt-1 text-sm text-[var(--muted)]">Already checked in</p>
              )}
            </div>
          )}
          {result.type === "handshake" && (
            <p className="mt-2 text-xl font-semibold">
              Connected with {(result.person as { name: string } | null)?.name}
            </p>
          )}
          {result.type === "room" && (
            <p className="mt-2 text-xl font-semibold">
              Checked into {(result.session as { title: string } | null)?.title}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
