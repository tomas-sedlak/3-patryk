import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getDemoTimeOfDay } from "@/lib/demo-clock";

export async function GET() {
  const now = await getDemoTimeOfDay();
  const clock = await prisma.demoClock.findUnique({ where: { id: "global" } });
  return NextResponse.json({ now, clock });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "organizer") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { frozenAt, offsetMs } = await req.json();
  const clock = await prisma.demoClock.upsert({
    where: { id: "global" },
    create: {
      id: "global",
      frozenAt: frozenAt ?? "10:55",
      offsetMs: offsetMs ?? 0,
    },
    update: {
      frozenAt: frozenAt === undefined ? undefined : frozenAt,
      offsetMs: offsetMs === undefined ? undefined : offsetMs,
    },
  });
  const now = await getDemoTimeOfDay();
  return NextResponse.json({ ok: true, now, clock });
}
