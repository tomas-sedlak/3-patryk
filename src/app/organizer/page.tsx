import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getDemoTimeOfDay } from "@/lib/demo-clock";
import { noticeFromConfig } from "@/lib/event-notice";
import { OrganizerClient } from "./OrganizerClient";
import { FeedbackReport } from "./FeedbackReport";
import { OrganizerOperations } from "./OrganizerOperations";
import { RoomManager } from "./RoomManager";
import { TaskBoard } from "./TaskBoard";
import { EventSettings } from "./EventSettings";
import { EventNoticeEditor } from "./EventNoticeEditor";
import type { OrganizerTask } from "@/lib/tasks";

export default async function OrganizerPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  if (user.role !== "organizer") redirect("/home");

  const [now, tickets, photos, help, feedback, sessions, attendees, venues, event] = await Promise.all([
    getDemoTimeOfDay(),
    prisma.ticket.findMany({ include: { user: true } }),
    prisma.photo.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.helpRequest.findMany({ orderBy: [{ resolved: "asc" }, { createdAt: "desc" }], take: 50 }),
    prisma.feedback.findMany(),
    prisma.session.findMany({
      include: { venue: true, _count: { select: { picks: true, checkIns: true } } },
      orderBy: { start: "asc" },
    }),
    prisma.user.findMany({
      where: { role: { in: ["attendee", "guest", "speaker"] } },
      include: { ticket: true, picks: { include: { session: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.venue.findMany({ orderBy: { name: "asc" } }),
    prisma.event.findFirst({ include: { tasks: { orderBy: { createdAt: "asc" } } } }),
  ]);

  const checkedIn = tickets.filter((t) => t.checkedInAt).length;
  const avg =
    feedback.length === 0
      ? 0
      : feedback.reduce((a, f) => a + f.rating, 0) / feedback.length;

  return (
    <main className="fade-up space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[var(--accent-2)]">Organizer</p>
          <h1 className="display text-4xl font-bold">Control room</h1>
        </div>
        <Link href="/speaker/main" className="btn btn-ghost text-xs">
          Speaker
        </Link>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="panel p-4">
          <p className="text-xs text-[var(--muted)]">Checked in</p>
          <p className="display text-3xl font-bold">
            {checkedIn}/{tickets.length}
          </p>
        </div>
        <div className="panel p-4">
          <p className="text-xs text-[var(--muted)]">Photos</p>
          <p className="display text-3xl font-bold">{photos.length}</p>
        </div>
        <div className="panel p-4">
          <p className="text-xs text-[var(--muted)]">Pulse avg</p>
          <p className="display text-3xl font-bold">{avg ? avg.toFixed(1) : "—"}</p>
        </div>
        <div className="panel p-4">
          <p className="text-xs text-[var(--muted)]">Demo clock</p>
          <p className="display text-3xl font-bold">{now}</p>
        </div>
      </div>

      {event && <EventSettings initialEvent={{ name: event.name, date: event.date, timezone: event.timezone, mapImage: event.mapImage }} />}

      {event && <EventNoticeEditor initialNotice={noticeFromConfig(event.config)} />}

      {event && <TaskBoard initialTasks={event.tasks.map((task) => ({
        id: task.id, title: task.title, owner: task.owner,
        phase: task.phase as OrganizerTask["phase"], status: task.status as OrganizerTask["status"], dueDate: task.dueDate,
      }))} today={new Intl.DateTimeFormat("en-CA", {
        timeZone: event.timezone, year: "numeric", month: "2-digit", day: "2-digit",
      }).format(new Date())} />}

      {event && <RoomManager venues={venues.map(v=>({id:v.id,name:v.name,mapX:v.mapX,mapY:v.mapY}))} mapImage={event.mapImage} />}
      <OrganizerOperations
        attendees={attendees.map((a) => ({
          id: a.id, name: a.name, email: a.email, role: a.role,
          isInternational: a.isInternational,
          checkedInAt: a.ticket?.checkedInAt?.toISOString() ?? null,
          sessionTitles: a.picks.map((p) => p.session.title),
        }))}
        sessions={sessions.map((s) => ({
          id: s.id, title: s.title, start: s.start, end: s.end,
          venueId: s.venueId, venueName: s.venue.name,
          picks: s._count.picks, checkIns: s._count.checkIns,
        }))}
        venues={venues.map((v) => ({ id: v.id, name: v.name }))}
      />

      <FeedbackReport
        sessions={sessions.map((s) => ({ id: s.id, title: s.title }))}
        responses={feedback.map((f) => ({ id: f.id, sessionId: f.sessionId, rating: f.rating, comment: f.comment, createdAt: f.createdAt.toISOString() }))}
      />

      <OrganizerClient
        sessions={sessions.map((s) => ({ id: s.id, title: s.title }))}
        photos={photos.map((p) => ({ id: p.id, url: p.url, approved: p.approved }))}
        help={help.map((h) => ({
          id: h.id,
          message: h.message,
          resolved: h.resolved,
          createdAt: h.createdAt.toISOString(),
        }))}
        initialTime={now}
      />
    </main>
  );
}
