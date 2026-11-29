import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getEvent } from "@/lib/event";

export default async function RecapPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");

  const [checkIns, feedback, handshakes, photos, picks, event] = await Promise.all([
    prisma.sessionCheckIn.findMany({
      where: { userId: user.id },
      include: { session: { include: { venue: true } } },
    }),
    prisma.feedback.findMany({
      where: { userId: user.id },
      include: { session: true },
    }),
    prisma.handshake.findMany({
      where: { fromUserId: user.id },
      include: { toUser: true },
    }),
    prisma.photo.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } }),
    prisma.agendaPick.findMany({
      where: { userId: user.id },
      include: { session: { include: { venue: true } } },
    }),
    getEvent(),
  ]);

  const ratingLabel = (r: number) => (r === 3 ? "Positive" : r === 2 ? "Neutral" : "Needs attention");

  return (
    <main className="fade-up space-y-5">
      <header>
        <p className="text-xs font-medium text-[var(--accent-2)]">After</p>
        <h1 className="display text-3xl font-bold">Your {event.name} story</h1>
      </header>

      <section className="panel p-5">
        <h2 className="font-semibold">Breakout choice</h2>
        {picks.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">No parallel pick saved.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {picks.map((p) => (
              <li key={p.id}>
                {p.session.title} · {p.session.venue.name}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel p-5">
        <h2 className="font-semibold">Sessions you checked into</h2>
        {checkIns.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">None yet — scan a room QR.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {checkIns.map((c) => (
              <li key={c.id}>
                {c.session.title} · {c.session.venue.name}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel p-5">
        <h2 className="font-semibold">Pulse feedback</h2>
        {feedback.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">No ratings yet.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {feedback.map((f) => (
              <li key={f.id}>
                {f.session.title} · {ratingLabel(f.rating)}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel p-5">
        <h2 className="font-semibold">People you met</h2>
        {handshakes.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">Scan handshake QRs to connect.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {handshakes.map((h) => (
              <li key={h.id}>
                {h.toUser.name} · {h.toUser.email}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel p-5">
        <h2 className="mb-3 font-semibold">Your photos</h2>
        {photos.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No snaps yet.</p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {photos.map((p) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p.id} src={p.url} alt="" className="aspect-square rounded-lg object-cover" />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
