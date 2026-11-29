"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import "./speaker-console.css";

export function SpeakerConsole({
  sessionId,
  title,
  room,
  slides: initialSlides,
  initialIndex,
  initialLive,
}: {
  sessionId: string;
  title: string;
  room: string;
  slides: string[];
  initialIndex: number;
  initialLive: boolean;
}) {
  const [slides, setSlides] = useState(initialSlides);
  const [index, setIndex] = useState(initialIndex);
  const [isLive, setIsLive] = useState(initialLive);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState("");
  const stageRef = useRef<HTMLDivElement>(null);
  const fullscreenButtonRef = useRef<HTMLButtonElement>(null);
  const busyRef = useRef(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(false);
  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    let wasFullscreen = false;
    const onFullscreenChange = () => {
      const active = document.fullscreenElement === stageRef.current;
      setFullscreen(active);
      if (active) stageRef.current?.focus({ preventScroll: true });
      else if (wasFullscreen) fullscreenButtonRef.current?.focus({ preventScroll: true });
      wasFullscreen = active;
    };
    const onFullscreenError = () => setFullscreenError("Fullscreen could not be opened. You can continue presenting in this window.");
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("fullscreenerror", onFullscreenError);
    return () => {
      mountedRef.current = false;
      uploadAbortRef.current?.abort();
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("fullscreenerror", onFullscreenError);
    };
  }, []);

  async function toggleFullscreen() {
    setFullscreenError("");
    try {
      if (document.fullscreenElement === stageRef.current) await document.exitFullscreen();
      else if (stageRef.current?.requestFullscreen) await stageRef.current.requestFullscreen();
      else setFullscreenError("Fullscreen is not supported in this browser. You can continue presenting in this window.");
    } catch {
      setFullscreenError("Fullscreen could not be opened. You can continue presenting in this window.");
    }
  }

  function handlePresentationKey(event: KeyboardEvent<HTMLDivElement>) {
    if (document.fullscreenElement !== stageRef.current || event.repeat || busyRef.current || !slides.length || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select"))) return;
    if (event.key === " " && target instanceof HTMLElement && target.closest("button, a, summary")) return;
    let next = index;
    if (["ArrowRight", "PageDown", " "].includes(event.key)) next = Math.min(slides.length - 1, index + 1);
    else if (["ArrowLeft", "PageUp"].includes(event.key)) next = Math.max(0, index - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = slides.length - 1;
    else return;
    event.preventDefault();
    if (next !== index) void control("goto", next);
  }

  async function control(action: string, i?: number) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/decks/${sessionId}/control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, index: i }),
      });
      let data: { error?: string; state?: { currentIndex?: number; isLive?: boolean } } | null = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok) {
        setError(
          typeof data?.error === "string" && data.error
            ? `${data.error} Please try again.`
            : "Could not update the deck. Check your connection and try again."
        );
        return;
      }
      if (
        !data?.state ||
        typeof data.state.currentIndex !== "number" ||
        typeof data.state.isLive !== "boolean"
      ) {
        setError("The server returned an unexpected response. Please try again.");
        return;
      }
      setIndex(data.state.currentIndex);
      setIsLive(data.state.isLive);
      setMsg(action === "live" ? "You’re live — attendees are following." : "");
    } catch {
      setError("Network error — could not reach the server. Check your connection and try again.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setMsg("");
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    try {
      const selected = [...files];
      const presentations = selected.filter((file) => /\.pptx$/i.test(file.name));
      if (presentations.length && (presentations.length !== 1 || selected.length !== 1)) {
        throw new Error("Choose one PowerPoint file, or a set of slide images. Do not mix them.");
      }
      let images = selected;
      if (presentations.length) {
        if (presentations[0].size > 25_000_000) throw new Error("Choose a PowerPoint file up to 25 MB.");
        setMsg("Preparing PowerPoint slides…");
        const { importPptx } = await import("@/lib/import-pptx");
        if (!mountedRef.current || controller.signal.aborted) return;
        images = await importPptx(presentations[0], (_progress, message) => {
          if (mountedRef.current && !controller.signal.aborted) setMsg(message);
        }, controller.signal);
      }
      if (!mountedRef.current || controller.signal.aborted) return;
      if (images.length === 0 || images.length > 50 || images.some((file) => file.size > 5_000_000 || !["image/png", "image/jpeg", "image/webp"].includes(file.type))) {
        throw new Error("Upload at most 50 PNG, JPEG or WebP slides, up to 5 MB each.");
      }
      if (images.reduce((total, file) => total + file.size, 0) > 50_000_000) throw new Error("Keep the combined slide images under 50 MB.");
      const form = new FormData();
      images.forEach((file) => form.append("slides", file));
      setMsg(`Uploading ${images.length} slides…`);
      const res = await fetch(`/api/decks/${sessionId}`, { method: "POST", body: form, signal: controller.signal });
      let data: { error?: string; deck?: { slides?: string[] } } | null = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!mountedRef.current || controller.signal.aborted) return;
      if (!res.ok) {
        setError(
          typeof data?.error === "string" && data.error
            ? `${data.error} Please try again.`
            : "Upload failed. Check the files and your connection, then try again."
        );
        return;
      }
      if (!data?.deck || !Array.isArray(data.deck.slides)) {
        setError("The server returned an unexpected response. Your slides were not updated.");
        return;
      }
      setSlides(data.deck.slides);
      setIndex(0);
      setIsLive(false);
      setMsg(`Uploaded ${data.deck.slides.length} slides`);
    } catch (cause) {
      if (mountedRef.current && !controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : "Could not import slides. Check your files and connection, then try again.");
      }
    } finally {
      busyRef.current = false;
      uploadAbortRef.current = null;
      if (uploadInputRef.current) uploadInputRef.current.value = "";
      if (mountedRef.current) {
        setBusy(false);
        setMsg((message) => message.startsWith("Uploaded ") ? message : "");
      }
    }
  }

  return (
    <div className="space-y-4">
      <div className="panel p-4">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-[var(--muted)]">{room}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={busy || !slides.length} onClick={() => control("live")}>
            Go live
          </button>
          <button className="btn btn-ghost" disabled={busy || !slides.length || !isLive} onClick={() => control("end")}>
            End live
          </button>
          <Link href={`/live/${sessionId}`} className="btn btn-teal text-sm">
            Attendee view
          </Link>
        </div>
        {isLive && (
          <p className="mt-3 flex items-center gap-2 text-sm text-[var(--accent)]">
            <span className="pulse-dot" /> Broadcasting slide {index + 1}
          </p>
        )}
      </div>

      <div ref={stageRef} role="region" aria-label="Presentation stage" tabIndex={0} onKeyDown={handlePresentationKey} className="speaker-stage panel overflow-hidden">
        <div className="speaker-stage-image aspect-video bg-[var(--bg-elevated)]">
          {slides[index] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={slides[index]} alt={`Slide ${index + 1} of ${slides.length}`} className="h-full w-full object-contain" />
          ) : (
            <div className="flex h-full items-center justify-center text-[var(--muted)]">
              Upload slides to begin
            </div>
          )}
        </div>
        <div className="speaker-stage-controls flex flex-wrap items-center gap-2 p-3">
          <span className="speaker-stage-count text-sm text-[var(--muted)]" aria-live="polite">
            {slides.length ? `${index + 1} / ${slides.length}` : "No slides"}{isLive ? " · Live" : ""}
          </span>
          <button className="btn btn-ghost" disabled={busy || index <= 0 || !slides.length} onClick={() => control("prev")}>
            Prev
          </button>
          <button className="btn btn-ghost" disabled={busy || index >= slides.length - 1 || !slides.length} onClick={() => control("next")}>
            Next
          </button>
          {fullscreen && <>
            <button className="btn btn-primary" disabled={busy || !slides.length} onClick={() => control("live")}>Go live</button>
            <button className="btn btn-ghost" disabled={busy || !slides.length || !isLive} onClick={() => control("end")}>End live</button>
          </>}
          <button ref={fullscreenButtonRef} type="button" className="btn btn-ghost" onClick={toggleFullscreen}>
            {fullscreen ? "Exit fullscreen" : "Fullscreen"}
          </button>
        </div>
        {(error || fullscreenError) && <p role="alert" className="speaker-stage-message px-3 pb-3 text-sm text-[var(--danger)]">{error || fullscreenError}</p>}
        {msg && <p role="status" className="speaker-stage-message px-3 pb-3 text-sm text-[var(--accent)]">{msg}</p>}
      </div>

      <div className="panel p-4">
        <label htmlFor="presentation-upload" className="mb-2 block text-sm font-medium">Upload presentation</label>
        <p className="mb-3 text-sm text-[var(--muted)]">Choose one PowerPoint file (.pptx, up to 25 MB), or up to 50 PNG, JPEG or WebP slide images (5 MB each, 50 MB total).</p>
        <p className="mb-3 text-sm text-[var(--muted)]">PowerPoint slides are imported as static images. Review formatting; animations and video are not included.</p>
        <input
          id="presentation-upload"
          ref={uploadInputRef}
          aria-label="Upload presentation"
          type="file"
          accept=".pptx,image/png,image/jpeg,image/webp"
          multiple
          disabled={busy}
          onChange={(e) => upload(e.target.files)}
          className="text-sm"
        />
      </div>
    </div>
  );
}
