"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRealtime } from "@/hooks/useRealtime";

type Photo = {
  id: string;
  url: string;
  caption: string | null;
  name?: string;
  createdAt: string;
};

function stopTracks(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function GalleryClient({ initial }: { initial: Photo[] }) {
  const [photos, setPhotos] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [opening, setOpening] = useState(false);
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [captured, setCaptured] = useState<Blob | null>(null);
  const [preview, setPreview] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewRef = useRef("");
  const requestRef = useRef(0);
  const openingRef = useRef(false);
  const capturingRef = useRef(false);
  const postingRef = useRef(false);
  const mountedRef = useRef(false);
  const channels = useMemo(() => ["gallery"], []);

  const stopCamera = useCallback(() => {
    requestRef.current += 1;
    openingRef.current = false;
    capturingRef.current = false;
    stopTracks(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const clearPreview = useCallback(() => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = "";
    setPreview("");
    setCaptured(null);
  }, []);

  const closeCamera = useCallback(() => {
    stopCamera();
    setCameraOpen(false);
    setOpening(false);
    setReady(false);
    setCapturing(false);
  }, [stopCamera]);

  useEffect(() => {
    mountedRef.current = true;
    const onVisibilityChange = () => {
      if (document.hidden) closeCamera();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      mountedRef.current = false;
      stopCamera();
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [closeCamera, stopCamera]);

  useRealtime(channels, (event) => {
    if (event.type === "gallery") {
      setPhotos((prev) => {
        if (prev.some((p) => p.id === event.data.id)) return prev;
        return [{
          id: event.data.id,
          url: event.data.url,
          caption: event.data.caption,
          createdAt: event.data.createdAt,
        }, ...prev];
      });
    }
  });

  async function openCamera() {
    if (openingRef.current || streamRef.current || postingRef.current || capturingRef.current) return;
    setError("");
    setStatus("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is unavailable. Open this page in a supported browser using HTTPS or localhost.");
      return;
    }
    openingRef.current = true;
    const request = ++requestRef.current;
    setCameraOpen(true);
    setOpening(true);
    setReady(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (!mountedRef.current || request !== requestRef.current || document.hidden) {
        stopTracks(stream);
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      openingRef.current = false;
      setOpening(false);
      stream.getVideoTracks().forEach((track) => track.addEventListener("ended", () => {
        if (streamRef.current !== stream || !mountedRef.current) return;
        closeCamera();
        setError("The camera stopped. Open the camera to try again.");
      }, { once: true }));
    } catch (cause) {
      if (!mountedRef.current || request !== requestRef.current) return;
      closeCamera();
      const denied = cause instanceof DOMException && ["NotAllowedError", "SecurityError"].includes(cause.name);
      setError(denied
        ? "Camera permission was denied. Allow camera access in your browser, then try again."
        : "Could not open the camera. Check that a camera is connected and not being used by another app.");
    }
  }

  function updateReady() {
    const video = videoRef.current;
    setReady(Boolean(streamRef.current && video && video.videoWidth > 0 && video.videoHeight > 0 && video.readyState >= 2));
  }

  async function capturePhoto() {
    const video = videoRef.current;
    if (capturingRef.current || !streamRef.current || !video || video.videoWidth <= 0 || video.videoHeight <= 0 || video.readyState < 2) return;
    capturingRef.current = true;
    setCapturing(true);
    setError("");
    const request = requestRef.current;
    try {
      const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not capture a photo. Please try again.");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      stopTracks(streamRef.current);
      streamRef.current = null;
      video.srcObject = null;
      setReady(false);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Could not capture a photo. Please try again.")), "image/jpeg", 0.82);
      });
      if (!mountedRef.current || request !== requestRef.current) return;
      clearPreview();
      previewRef.current = URL.createObjectURL(blob);
      setPreview(previewRef.current);
      setCaptured(blob);
      setCameraOpen(false);
      setStatus("Photo captured. Review it before posting.");
    } catch (cause) {
      if (!mountedRef.current || request !== requestRef.current) return;
      closeCamera();
      setError(cause instanceof Error ? cause.message : "Could not capture a photo. Please try again.");
    } finally {
      if (mountedRef.current && request === requestRef.current) {
        capturingRef.current = false;
        setCapturing(false);
      }
    }
  }

  async function postPhoto() {
    if (!captured || postingRef.current) return;
    postingRef.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const form = new FormData();
      form.append("photo", captured, "capture.jpg");
      const res = await fetch("/api/photos", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not post your photo. Please try again.");
      const photo = data.photo as Photo | undefined;
      if (!photo?.id || !photo.url) throw new Error("Could not confirm your photo was posted. Refresh the gallery before trying again.");
      if (!mountedRef.current) return;
      setPhotos((prev) => prev.some((item) => item.id === photo.id) ? prev : [photo, ...prev]);
      clearPreview();
      setStatus("Photo posted.");
    } catch (cause) {
      if (mountedRef.current) setError(cause instanceof Error ? cause.message : "Could not post your photo. Please try again.");
    } finally {
      postingRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <section aria-label="Take an event photo" className="panel space-y-4 p-4">
        <div>
          <h2 className="font-semibold">Share a moment</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Take a photo here, review it, then post it to the event gallery.</p>
        </div>
        {!cameraOpen && !preview && (
          <button type="button" className="btn btn-primary" onClick={openCamera}>Open camera</button>
        )}
        {cameraOpen && (
          <section aria-label="Camera preview" className="space-y-3">
            <video
              ref={(node) => {
                videoRef.current = node;
                if (node && streamRef.current) node.srcObject = streamRef.current;
              }}
              autoPlay muted playsInline
              aria-label="Live camera preview"
              onLoadedMetadata={updateReady}
              onCanPlay={updateReady}
              className="max-h-[60vh] w-full rounded-lg bg-[var(--bg-elevated)] object-contain"
            />
            {opening && <p role="status" className="text-sm text-[var(--muted)]">Opening camera…</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={capturePhoto} disabled={!ready || capturing}>
                {capturing ? "Capturing…" : "Capture photo"}
              </button>
              <button type="button" className="btn btn-ghost" onClick={closeCamera}>Close camera</button>
            </div>
          </section>
        )}
        {preview && (
          <section aria-label="Captured photo review" className="space-y-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Your captured photo, ready to review" className="max-h-[60vh] w-full rounded-lg object-contain" />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={postPhoto} disabled={busy}>{busy ? "Posting…" : "Post photo"}</button>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { clearPreview(); void openCamera(); }}>Retake</button>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { clearPreview(); setError(""); setStatus(""); }}>Discard photo</button>
            </div>
          </section>
        )}
        {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
        {status && <p role="status" className="text-sm text-[var(--muted)]">{status}</p>}
      </section>
      {photos.length === 0 ? (
        <div className="panel p-8 text-center text-[var(--muted)]">No photos yet — be the first.</div>
      ) : (
        <div className="masonry">
          {photos.map((photo) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={photo.id} src={photo.url} alt={photo.caption || "Event photo"} />
          ))}
        </div>
      )}
    </div>
  );
}
