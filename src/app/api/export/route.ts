import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { csvCell } from "@/lib/organizer";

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

  const rows: string[][] = [
    ["section", "key", "value"],
    ["summary", "entrance_checked_in", String(tickets.filter((t) => t.checkedInAt).length)],
    ["summary", "tickets_total", String(tickets.length)],
    ["summary", "session_checkins", String(checkIns.length)],
    ["summary", "photos", String(photos.length)],
    ["summary", "feedback_count", String(feedback.length)],
    ...tickets.map((t) => [
      "ticket",
      t.user.email,
      t.checkedInAt ? t.checkedInAt.toISOString() : "not_checked_in",
    ]),
    ...checkIns.map((c) => [
      "checkin",
      c.user.email,
      `${c.session.title} @ ${c.at.toISOString()}`,
    ]),
    ...feedback.map((f) => ["feedback", f.sessionId, `rating=${f.rating}`]),
  ];

  // BOM keeps Excel on UTF-8; every cell is quoted/escaped so punctuation and
  // spreadsheet formulas in user-provided values stay literal text.
  const csv = "\ufeff" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv;charset=utf-8",
      "Content-Disposition": 'attachment; filename="daypath-export.csv"',
    },
  });
}
