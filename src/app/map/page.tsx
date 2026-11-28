import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getEvent, getNowNext } from "@/lib/event";
import { VenueMap } from "./VenueMap";

export default async function MapPage({
  searchParams,
}: {
  searchParams: Promise<{ venue?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/");
  const sp = await searchParams;
  const [event, nowNext] = await Promise.all([getEvent(), getNowNext(user.id)]);
  const requestedVenue =
    sp.venue && event.venues.some((v) => v.id === sp.venue) ? sp.venue : undefined;
  const highlight =
    requestedVenue ??
    nowNext.next?.venueId ??
    nowNext.current?.venueId ??
    event.venues[0]?.id ??
    "";

  return (
    <main className="fade-up space-y-5">
      <header>
        <p className="text-xs uppercase tracking-[0.25em] text-[var(--accent-2)]">Venue</p>
        <h1 className="display text-4xl font-bold">Find your room</h1>
        <p className="mt-2 text-[var(--muted)]">
          Next up:{" "}
          {nowNext.next
            ? `${nowNext.next.title} · ${nowNext.next.venue.name}`
            : nowNext.current
              ? `${nowNext.current.title} · ${nowNext.current.venue.name}`
              : "Explore freely"}
        </p>
      </header>
      <VenueMap
        venues={event.venues.map((v) => ({
          id: v.id,
          name: v.name,
          mapX: v.mapX ?? 50,
          mapY: v.mapY ?? 50,
        }))}
        highlightId={highlight}
        mapImage={event.mapImage}
      />
    </main>
  );
}
