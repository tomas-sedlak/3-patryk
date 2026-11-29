import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getEvent } from "@/lib/event";
import { noticeFromConfig } from "@/lib/event-notice";
import { prisma } from "@/lib/db";
import { RunSheet } from "./RunSheet";

export default async function RunSheetPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  if (user.role !== "organizer") redirect("/home");

  const event = await getEvent();

  const sessions = await prisma.session.findMany({
    where: { eventId: event.id },
    include: {
      venue: true,
      _count: { select: { picks: true, checkIns: true } },
    },
    orderBy: { start: "asc" },
  });

  return (
    <RunSheet
      event={{
        name: event.name,
        date: event.date,
        timezone: event.timezone,
      }}
      venues={event.venues.map((v) => ({ id: v.id, name: v.name }))}
      sessions={sessions.map((s) => ({
        id: s.id,
        title: s.title,
        start: s.start,
        end: s.end,
        venueId: s.venueId,
        venueName: s.venue.name,
        picks: s._count.picks,
        checkIns: s._count.checkIns,
      }))}
      notice={noticeFromConfig(event.config)}
      generatedAt={new Date().toISOString()}
    />
  );
}
