import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { sessionId, rating, comment } = await req.json();
  if (!sessionId || ![1, 2, 3].includes(Number(rating))) {
    return NextResponse.json({ error: "Invalid feedback" }, { status: 400 });
  }

  const feedback = await prisma.feedback.upsert({
    where: { userId_sessionId: { userId: user.id, sessionId } },
    create: {
      userId: user.id,
      sessionId,
      rating: Number(rating),
      comment: comment || null,
    },
    update: {
      rating: Number(rating),
      comment: comment || null,
    },
  });

  return NextResponse.json({ ok: true, feedback });
}

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "organizer") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const rows = await prisma.feedback.groupBy({
    by: ["sessionId", "rating"],
    _count: true,
  });
  return NextResponse.json({ rows });
}
