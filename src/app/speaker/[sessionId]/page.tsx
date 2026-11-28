import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SpeakerConsole } from "./SpeakerConsole";

type Props = { params: Promise<{ sessionId: string }> };

export default async function SpeakerPage({ params }: Props) {
  const user = await getSessionUser();
  if (!user) redirect("/");
  if (!["speaker", "organizer"].includes(user.role)) redirect("/home");

  const { sessionId } = await params;
  const sessions = await prisma.session.findMany({
    include: { venue: true },
    orderBy: { start: "asc" },
  });
  const session = sessions.find((s) => s.id === sessionId) || sessions[0];
  if (!session) redirect("/home");

  const deck = await prisma.deck.findUnique({ where: { sessionId: session.id } });
  const state = await prisma.deckState.findUnique({ where: { sessionId: session.id } });
  const slides = JSON.parse(deck?.slides || "[]") as string[];

  return (
    <main className="fade-up space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[var(--accent-2)]">Speaker</p>
          <h1 className="display text-4xl font-bold">Console</h1>
        </div>
        <Link href="/organizer" className="btn btn-ghost text-xs">
          Organizer
        </Link>
      </header>

      <div className="flex flex-wrap gap-2">
        {sessions
          .filter((s) => s.id === "main" || s.id.startsWith("b"))
          .map((s) => (
            <Link
              key={s.id}
              href={`/speaker/${s.id}`}
              className={`chip ${s.id === session.id ? "active" : ""}`}
            >
              {s.title}
            </Link>
          ))}
      </div>

      <SpeakerConsole
        sessionId={session.id}
        title={session.title}
        room={session.venue.name}
        slides={slides}
        initialIndex={state?.currentIndex ?? 0}
        initialLive={state?.isLive ?? false}
      />
    </main>
  );
}
