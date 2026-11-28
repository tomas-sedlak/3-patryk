import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createRoomToken } from "@/lib/ticket";
import { qrDataUrl } from "@/lib/qr";

type Props = { params: Promise<{ venueId: string }> };

export default async function RoomPosterPage({ params }: Props) {
  const user = await getSessionUser();
  if (!user) redirect("/");
  const { venueId } = await params;

  const sessions = await prisma.session.findMany({
    where: { venueId },
    include: { venue: true },
  });
  if (!sessions.length) redirect("/map");

  const cards = await Promise.all(
    sessions.map(async (s) => {
      const token = await createRoomToken(s.id);
      const qr = await qrDataUrl(token, 220);
      return { session: s, qr };
    }),
  );

  return (
    <main className="fade-up space-y-5">
      <header>
        <p className="text-xs uppercase tracking-[0.25em] text-[var(--accent-2)]">Room QR</p>
        <h1 className="display text-4xl font-bold">{sessions[0].venue.name}</h1>
        <p className="mt-2 text-[var(--muted)]">Print these posters for soft session check-in.</p>
      </header>
      {cards.map(({ session, qr }) => (
        <div key={session.id} className="panel p-5 text-center">
          <h2 className="font-semibold">{session.title}</h2>
          <p className="text-sm text-[var(--muted)]">
            {session.start}–{session.end}
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Room QR" className="mx-auto mt-4 rounded-xl bg-white p-3" />
        </div>
      ))}
      <Link href="/staff/scan" className="btn btn-ghost">
        Open scanner
      </Link>
    </main>
  );
}
