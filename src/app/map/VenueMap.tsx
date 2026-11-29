"use client";

export function VenueMap({
  venues,
  highlightId,
  mapImage,
}: {
  venues: { id: string; name: string; mapX: number; mapY: number }[];
  highlightId: string;
  mapImage: string;
}) {
  return (
    <div className="panel overflow-hidden p-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[var(--bg-elevated)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={mapImage}
          alt="Venue map"
          className="absolute inset-0 h-full w-full object-cover opacity-90"
        />
        {venues.map((v) => {
          const active = v.id === highlightId;
          return (
            <div
              key={v.id}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${v.mapX}%`, top: `${v.mapY}%` }}
            >
              <div
                className={`rounded-full px-2.5 py-1 text-[10px] font-semibold shadow-lg ${
                  active
                    ? "bg-[var(--bg-card)] text-[var(--accent)] ring-2 ring-[var(--accent)]"
                    : "bg-[var(--bg-card)] text-[var(--ink)] border border-[var(--line)]"
                }`}
              >
                {v.name}
              </div>
            </div>
          );
        })}
      </div>
      <ul className="mt-4 space-y-2 px-1">
        {venues.map((v) => (
          <li
            key={v.id}
            className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${
              v.id === highlightId ? "bg-[var(--bg-elevated)] text-[var(--accent)]" : ""
            }`}
          >
            <span>{v.name}</span>
            {v.id === highlightId && <span className="text-xs font-medium">Next</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
