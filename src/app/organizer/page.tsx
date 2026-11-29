import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getEventTime } from "@/lib/event-clock";
import { noticeFromConfig } from "@/lib/event-notice";
import { OrganizerClient } from "./OrganizerClient";
import { FeedbackReport } from "./FeedbackReport";
import { OrganizerOperations } from "./OrganizerOperations";
import { RoomManager } from "./RoomManager";
import { TaskBoard } from "./TaskBoard";
import { EventSettings } from "./EventSettings";
import { EventNoticeEditor } from "./EventNoticeEditor";
import type { OrganizerTask } from "@/lib/tasks";
import { OrganizerWorkspace, OrganizerSection, OrganizerSectionLink } from "./OrganizerWorkspace";

export default async function OrganizerPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  if (user.role !== "organizer") redirect("/home");

  const [tickets, photos, help, feedback, sessions, attendees, venues, event] = await Promise.all([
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
    <Suspense fallback={<p>Loading workspace…</p>}>
    <OrganizerWorkspace eventName={event?.name ?? "Your event"}>
      <OrganizerSection name="overview">
      <div className="organizer-stats">
        <div className="panel organizer-stat">
          <p>Checked in</p>
          <strong>
            {checkedIn}/{tickets.length}
          </strong>
        </div>
        <div className="panel organizer-stat">
          <p>Photos</p>
          <strong>{photos.length}</strong>
        </div>
        <div className="panel organizer-stat">
          <p>Average rating / 3</p>
          <strong>{avg ? avg.toFixed(1) : "—"}</strong>
        </div>
        <div className="panel organizer-stat">
          <p>Event time{event ? ` · ${event.timezone}` : ""}</p>
          <strong>{event ? getEventTime(event.timezone).time : "—"}</strong>
        </div>
      </div>
      <div className="organizer-shortcuts">
        <OrganizerSectionLink section="planning" className="panel organizer-shortcut">
          <strong>Prepare your event</strong><p>Assign tasks, set deadlines and track your checklist.</p>
        </OrganizerSectionLink>
        <OrganizerSectionLink section="programme" className="panel organizer-shortcut">
          <strong>Review the programme</strong><p>Manage sessions and rooms, or prepare the team&apos;s run sheet.</p>
        </OrganizerSectionLink>
        <OrganizerSectionLink section="attendees" className="panel organizer-shortcut">
          <strong>Manage arrivals</strong><p>Find registered participants and check them in.</p>
        </OrganizerSectionLink>
        <OrganizerSectionLink section="communications" className="panel organizer-shortcut">
          <strong>Keep everyone informed</strong><p>Publish a notice or send an announcement.</p>
        </OrganizerSectionLink>
      </div>
      <section className="panel organizer-overview-help" aria-labelledby="overview-help-heading">
        <h2 id="overview-help-heading">Help requests</h2>
        <p>{help.filter((request) => !request.resolved).length} open requests in the latest workspace snapshot.</p>
        <OrganizerSectionLink section="communications" className="btn btn-ghost text-sm">Open help desk</OrganizerSectionLink>
      </section>
      </OrganizerSection>
      <OrganizerSection name="settings">
      {event && <EventSettings initialEvent={{ name: event.name, date: event.date, timezone: event.timezone, mapImage: event.mapImage }} />}
      </OrganizerSection>
      <OrganizerSection name="communications">
      {event && <EventNoticeEditor initialNotice={noticeFromConfig(event.config)} />}
      </OrganizerSection>
      <OrganizerSection name="planning">
      {event && <TaskBoard initialTasks={event.tasks.map((task) => ({
        id: task.id, title: task.title, owner: task.owner,
        phase: task.phase as OrganizerTask["phase"], status: task.status as OrganizerTask["status"], dueDate: task.dueDate,
      }))} today={new Intl.DateTimeFormat("en-CA", {
        timeZone: event.timezone, year: "numeric", month: "2-digit", day: "2-digit",
      }).format(new Date())} />}
      </OrganizerSection>
      <OrganizerSection name="programme">
      {event && <RoomManager venues={venues.map(v=>({id:v.id,name:v.name,mapX:v.mapX,mapY:v.mapY}))} mapImage={event.mapImage} />}
      </OrganizerSection>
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

      <OrganizerSection name="feedback">
      <FeedbackReport
        sessions={sessions.map((s) => ({ id: s.id, title: s.title }))}
        responses={feedback.map((f) => ({ id: f.id, sessionId: f.sessionId, rating: f.rating, comment: f.comment, createdAt: f.createdAt.toISOString() }))}
      />
      </OrganizerSection>
      <OrganizerClient
        sessions={sessions.map((s) => ({ id: s.id, title: s.title }))}
        photos={photos.map((p) => ({ id: p.id, url: p.url, approved: p.approved }))}
        help={help.map((h) => ({
          id: h.id,
          message: h.message,
          resolved: h.resolved,
          createdAt: h.createdAt.toISOString(),
        }))}
      />
    </OrganizerWorkspace>
    </Suspense>
  );
}
