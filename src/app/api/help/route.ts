import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { publish } from "@/lib/realtime";

export async function GET() {
  const user = await getSessionUser();
  if (!user || !["organizer", "staff"].includes(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const requests = await prisma.helpRequest.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json({ requests });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  const { message } = await req.json();
  if (!message) return NextResponse.json({ error: "Message required" }, { status: 400 });

  const row = await prisma.helpRequest.create({
    data: {
      userId: user?.id,
      message: String(message).slice(0, 500),
    },
  });

  publish({
    channel: "help",
    type: "help",
    data: { id: row.id, message: row.message },
  });

  return NextResponse.json({ ok: true, request: row });
}

export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user || !["organizer", "staff"].includes(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id, resolved } = await req.json();
  const row = await prisma.helpRequest.update({
    where: { id },
    data: { resolved: Boolean(resolved) },
  });
  return NextResponse.json({ ok: true, request: row });
}
