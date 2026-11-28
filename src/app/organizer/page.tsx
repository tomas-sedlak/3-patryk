import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getDemoTimeOfDay } from "@/lib/demo-clock";
import { OrganizerClient } from "./OrganizerClient";

export default async function OrganizerPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  if (user.role !== "organizer") redirect("/home");

  const [now, tickets, photos, help, feedback, sessions] = await Promise.all([
    getDemoTimeOfDay(),
    prisma.ticket.findMany({ include: { user: true } }),
    prisma.photo.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.helpRequest.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.feedback.findMany(),
    prisma.session.findMany({ include: { venue: true }, orderBy: { start: "asc" } }),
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
