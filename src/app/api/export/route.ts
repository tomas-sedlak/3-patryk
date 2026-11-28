import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "organizer") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [tickets, checkIns, feedback, photos] = await Promise.all([
    prisma.ticket.findMany({ include: { user: true } }),
    prisma.sessionCheckIn.findMany({ include: { user: true, session: true } }),
    prisma.feedback.findMany({ include: { session: true } }),
    prisma.photo.findMany(),
  ]);

  const lines = [
    "section,key,value",
    `summary,entrance_checked_in,${tickets.filter((t) => t.checkedInAt).length}`,
    `summary,tickets_total,${tickets.length}`,
    `summary,session_checkins,${checkIns.length}`,
    `summary,photos,${photos.length}`,
    `summary,feedback_count,${feedback.length}`,
    ...tickets.map(
      (t) =>
        `ticket,${t.user.email},${t.checkedInAt ? t.checkedInAt.toISOString() : "not_checked_in"}`,
    ),
    ...checkIns.map(
      (c) => `checkin,${c.user.email},${c.session.title} @ ${c.at.toISOString()}`,
    ),
    ...feedback.map((f) => `feedback,${f.sessionId},rating=${f.rating}`),
  ];

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": 'attachment; filename="daypath-export.csv"',
    },
  });
}
