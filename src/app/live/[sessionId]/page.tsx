import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { LiveViewer } from "./LiveViewer";

type Props = { params: Promise<{ sessionId: string }> };

export default async function LivePage({ params }: Props) {
  const user = await getSessionUser();
  if (!user) redirect("/");
  const { sessionId } = await params;

  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: { venue: true, deck: true, deckState: true },
  });
  if (!session) redirect("/home");

  const slides = JSON.parse(session.deck?.slides || "[]") as string[];

  return (
    <main className="fade-up space-y-4">
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[var(--accent-2)]">Live slides</p>
          <h1 className="display text-3xl font-bold">{session.title}</h1>
          <p className="text-sm text-[var(--muted)]">{session.venue.name}</p>
        </div>
      </header>
      <LiveViewer
        sessionId={sessionId}
        slides={slides}
        initialIndex={session.deckState?.currentIndex ?? 0}
        initialLive={session.deckState?.isLive ?? false}
      />
    </main>
  );
}
