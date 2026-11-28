import Link from "next/link";
import { getEventConfig } from "@/lib/event";

type Props = { params: Promise<{ landmarkId: string }> };

export default async function LandmarkPage({ params }: Props) {
  const { landmarkId } = await params;
  const config = await getEventConfig();
  const landmark = config.landmarks?.find((l) => l.id === landmarkId);

  return (
    <main className="fade-up space-y-5 pt-8">
      <p className="text-xs uppercase tracking-[0.25em] text-[var(--accent-2)]">Wayfinding</p>
      <h1 className="display text-4xl font-bold">{landmark?.title || "Landmark"}</h1>
      <p className="text-lg text-[var(--muted)]">
        {landmark?.hint || "Follow the signs to your next room."}
      </p>
      <Link
        href={landmark ? `/map?venue=${landmark.venueId}` : "/map"}
        className="btn btn-primary"
      >
        Open map
      </Link>
    </main>
  );
}
