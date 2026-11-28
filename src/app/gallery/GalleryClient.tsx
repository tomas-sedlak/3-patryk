"use client";

import { useMemo, useRef, useState } from "react";
import { useRealtime } from "@/hooks/useRealtime";

type Photo = {
  id: string;
  url: string;
  caption: string | null;
  name?: string;
  createdAt: string;
};

async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const max = 1600;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("compress failed"))),
      "image/jpeg",
      0.82,
    );
  });
}

export function GalleryClient({ initial }: { initial: Photo[] }) {
  const [photos, setPhotos] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const channels = useMemo(() => ["gallery"], []);

  useRealtime(channels, (event) => {
    if (event.type === "gallery") {
      setPhotos((prev) => {
        if (prev.some((p) => p.id === event.data.id)) return prev;
        return [
          {
            id: event.data.id,
            url: event.data.url,
            caption: event.data.caption,
            createdAt: event.data.createdAt,
          },
          ...prev,
        ];
      });
    }
  });

  async function onFile(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const blob = await compress(file);
      const form = new FormData();
      form.append("photo", blob, "capture.jpg");
      const res = await fetch("/api/photos", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          {busy ? "Uploading…" : "Capture photo"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => onFile(e.target.files?.[0] || null)}
        />
        {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
      </div>

      {photos.length === 0 ? (
        <div className="panel p-8 text-center text-[var(--muted)]">
          No photos yet — be the first.
        </div>
      ) : (
        <div className="masonry">
          {photos.map((p) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p.id} src={p.url} alt={p.caption || "Event photo"} />
          ))}
        </div>
      )}
    </div>
  );
}
