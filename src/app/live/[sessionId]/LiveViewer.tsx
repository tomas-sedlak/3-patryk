"use client";

import { useMemo, useState } from "react";
import { useRealtime } from "@/hooks/useRealtime";

export function LiveViewer({
  sessionId,
  slides,
  initialIndex,
  initialLive,
}: {
  sessionId: string;
  slides: string[];
  initialIndex: number;
  initialLive: boolean;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [isLive, setIsLive] = useState(initialLive);
  const [manual, setManual] = useState(false);
  const channels = useMemo(() => [`deck:${sessionId}`], [sessionId]);

  useRealtime(channels, (event) => {
    if (event.type === "deck" && event.data.sessionId === sessionId) {
      setIsLive(event.data.isLive);
      if (event.data.isLive || !manual) {
        setIndex(event.data.index);
        if (event.data.isLive) setManual(false);
      }
    }
  });

  const slide = slides[index];

  return (
    <div className="space-y-3">
      <div className="panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-2 text-sm">
          <span className="flex items-center gap-2">
            {isLive ? (
              <>
                <span className="pulse-dot" /> Following speaker
              </>
            ) : (
              "Replay mode — scrub freely"
            )}
          </span>
          <span className="text-[var(--muted)]">
            {slides.length ? `${index + 1} / ${slides.length}` : "No slides"}
          </span>
        </div>
        <div className="relative aspect-video bg-[var(--bg-elevated)]">
          {slide ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={slide} alt={`Slide ${index + 1}`} className="h-full w-full object-contain" />
          ) : (
            <div className="flex h-full items-center justify-center text-[var(--muted)]">
              Waiting for deck…
            </div>
          )}
        </div>
      </div>

      {!isLive && slides.length > 0 && (
        <div className="flex gap-2">
          <button
            className="btn btn-ghost flex-1"
            onClick={() => {
              setManual(true);
              setIndex((i) => Math.max(0, i - 1));
            }}
          >
            Prev
          </button>
          <button
            className="btn btn-ghost flex-1"
            onClick={() => {
              setManual(true);
              setIndex((i) => Math.min(slides.length - 1, i + 1));
            }}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
