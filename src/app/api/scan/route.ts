import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { verifyScanToken } from "@/lib/ticket";
import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  const scanner = await getSessionUser();
  if (!scanner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { token } = await req.json();
  if (!token || typeof token !== "string") {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }

  const payload = await verifyScanToken(token);
  if (!payload) {
    return NextResponse.json({ ok: false, error: "Invalid QR" }, { status: 400 });
  }

  if (payload.typ === "entrance") {
    if (!["staff", "organizer"].includes(scanner.role)) {
      return NextResponse.json({ error: "Staff only" }, { status: 403 });
    }
    const ticket = await prisma.ticket.findUnique({
      where: { id: payload.tid },
      include: { user: true },
    });
    if (!ticket) {
      return NextResponse.json({ ok: false, error: "Ticket not found" }, { status: 404 });
    }
    const already = Boolean(ticket.checkedInAt);
    if (!already) {
      await prisma.ticket.update({
        where: { id: ticket.id },
        data: { checkedInAt: new Date() },
      });
    }
    return NextResponse.json({
      ok: true,
      type: "entrance",
      already,
      attendee: {
        name: ticket.user.name,
        email: ticket.user.email,
        isInternational: ticket.user.isInternational,
        role: ticket.user.role,
      },
    });
  }

  if (payload.typ === "handshake") {
    if (payload.uid === scanner.id) {
      return NextResponse.json({ ok: false, error: "That's your own card" }, { status: 400 });
    }
    await prisma.handshake.upsert({
      where: {
        fromUserId_toUserId: { fromUserId: scanner.id, toUserId: payload.uid },
      },
      create: { fromUserId: scanner.id, toUserId: payload.uid },
      update: {},
    });
    await prisma.handshake.upsert({
      where: {
        fromUserId_toUserId: { fromUserId: payload.uid, toUserId: scanner.id },
      },
      create: { fromUserId: payload.uid, toUserId: scanner.id },
      update: {},
    });
    const other = await prisma.user.findUnique({ where: { id: payload.uid } });
    return NextResponse.json({
      ok: true,
      type: "handshake",
      person: other
        ? { name: other.name, email: other.email, interests: JSON.parse(other.interests || "[]") }
        : null,
    });
  }

  if (payload.typ === "room") {
    await prisma.sessionCheckIn.upsert({
      where: {
        userId_sessionId: { userId: scanner.id, sessionId: payload.sid },
      },
      create: { userId: scanner.id, sessionId: payload.sid },
      update: { at: new Date() },
    });
    const session = await prisma.session.findUnique({
      where: { id: payload.sid },
      include: { venue: true },
    });
    return NextResponse.json({
      ok: true,
      type: "room",
      session: session
        ? { id: session.id, title: session.title, room: session.venue.name }
        : null,
    });
  }

  return NextResponse.json({ error: "Unknown type" }, { status: 400 });
}
