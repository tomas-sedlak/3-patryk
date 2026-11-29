import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getEvent } from "@/lib/event";
import { prisma } from "@/lib/db";
import { AgendaClient } from "./AgendaClient";
import { EventNoticeBanner } from "@/components/EventNoticeBanner";
import { noticeFromConfig } from "@/lib/event-notice";

export default async function AgendaPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");

  const event = await getEvent();
  const picks = await prisma.agendaPick.findMany({ where: { userId: user.id } });

  return (
    <main className="fade-up space-y-5">
      <header>
        <p className="text-xs uppercase tracking-[0.25em] text-[var(--accent-2)]">Agenda</p>
        <h1 className="display text-4xl font-bold">Build My Day</h1>
        <p className="mt-2 text-[var(--muted)]">
          Pick one breakout when sessions run in parallel. That choice drives Now/Next and pushes.
        </p>
      </header>
      <EventNoticeBanner initialNotice={noticeFromConfig(event.config)} />
      <AgendaClient
        sessions={event.sessions.map((s) => ({
          id: s.id,
          title: s.title,
          start: s.start,
          end: s.end,
          track: s.track,
          parallelGroup: s.parallelGroup,
          venueName: s.venue.name,
          venueId: s.venueId,
        }))}
        initialPicks={Object.fromEntries(picks.map((p) => [p.groupKey, p.sessionId]))}
      />
    </main>
  );
}
