import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const picks = await prisma.agendaPick.findMany({
    where: { userId: user.id },
    include: { session: { include: { venue: true } } },
  });
  return NextResponse.json({ picks });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { sessionId } = await req.json();
  const session = await prisma.session.findUnique({ where: { id: sessionId } });
  if (!session || !session.parallelGroup) {
    return NextResponse.json({ error: "Not a parallel session" }, { status: 400 });
  }

  const pick = await prisma.agendaPick.upsert({
    where: {
      userId_groupKey: { userId: user.id, groupKey: session.parallelGroup },
    },
    create: {
      userId: user.id,
      sessionId: session.id,
      groupKey: session.parallelGroup,
    },
    update: { sessionId: session.id },
  });

  return NextResponse.json({ ok: true, pick });
}
