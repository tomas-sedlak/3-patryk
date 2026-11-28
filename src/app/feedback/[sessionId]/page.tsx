import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { FeedbackClient } from "./FeedbackClient";

type Props = { params: Promise<{ sessionId: string }> };

export default async function FeedbackPage({ params }: Props) {
  const user = await getSessionUser();
  if (!user) redirect("/");
  const { sessionId } = await params;
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: { venue: true },
  });
  if (!session) redirect("/home");

  return (
    <main className="fade-up space-y-5">
      <header>
        <p className="text-xs uppercase tracking-[0.25em] text-[var(--accent-2)]">Pulse</p>
        <h1 className="display text-4xl font-bold">How was it?</h1>
        <p className="mt-2 text-[var(--muted)]">
          {session.title} · {session.venue.name}
        </p>
      </header>
      <FeedbackClient sessionId={session.id} />
    </main>
  );
}
