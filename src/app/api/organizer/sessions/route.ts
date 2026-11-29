import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { randomUUID } from "node:crypto";
import { roomClashes, validateSessionEdit, validateSessionCreate } from "@/lib/organizer";

export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "organizer") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const parsed = validateSessionEdit(body);
  if (parsed.error !== undefined) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const edit = parsed.value;

  try {
    // Check availability and write together: concurrent changes cannot double-book a room.
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.session.findUnique({ where: { id: edit.id } });
      if (!current) return { status: 404, error: "Session not found." };
      const venue = await tx.venue.findUnique({ where: { id: edit.venueId } });
      if (!venue || venue.eventId !== current.eventId) {
        return { status: 400, error: "Choose a room belonging to this event." };
      }
      const sessions = await tx.session.findMany({ where: { eventId: current.eventId } });
      const conflicts = roomClashes(edit, sessions);
      if (conflicts.length) {
        return {
          status: 409,
          error: `${venue.name} is already booked for ${conflicts.map((s) => `${s.title} (${s.start}–${s.end})`).join(", ")}. Choose another room or time.`,
        };
      }
      const updated = await tx.session.update({
        where: { id: edit.id },
        data: { title: edit.title, start: edit.start, end: edit.end, venueId: edit.venueId },
        include: { venue: true, _count: { select: { picks: true, checkIns: true } } },
      });
      return {
        status: 200,
        session: {
          id: updated.id, title: updated.title, start: updated.start, end: updated.end,
          venueId: updated.venueId, venueName: updated.venue.name,
          picks: updated._count.picks, checkIns: updated._count.checkIns,
        },
      };
    });
    if (result.error) return NextResponse.json({ error: result.error }, { status: result.status });
    for (const path of ["/organizer", "/agenda", "/home", "/map", "/recap"]) revalidatePath(path);
    return NextResponse.json({ session: result.session });
  } catch (error) {
    console.error("Session update failed", error);
    return NextResponse.json({ error: "Could not save the session. Please retry." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "organizer") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const parsed = validateSessionCreate(body);
  if (parsed.error !== undefined) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const edit = { ...parsed.value, id: randomUUID() };

  try {
    const result = await prisma.$transaction(async (tx) => {
      const event = await tx.event.findFirst();
      if (!event) return { status: 404, error: "Event not found." };
      const venue = await tx.venue.findUnique({ where: { id: edit.venueId } });
      if (!venue || venue.eventId !== event.id) {
        return { status: 400, error: "Choose a room belonging to this event." };
      }
      const sessions = await tx.session.findMany({ where: { eventId: event.id } });
      const conflicts = roomClashes(edit, sessions);
      if (conflicts.length) {
        return {
          status: 409,
          error: `${venue.name} is already booked for ${conflicts
            .map((s) => `${s.title} (${s.start}–${s.end})`)
            .join(", ")}. Choose another room or time.`,
        };
      }
      const created = await tx.session.create({
        data: {
          id: edit.id,
          title: edit.title,
          start: edit.start,
          end: edit.end,
          venueId: edit.venueId,
          eventId: event.id,
        },
        include: { venue: true, _count: { select: { picks: true, checkIns: true } } },
      });
      return {
        status: 201,
        session: {
          id: created.id,
          title: created.title,
          start: created.start,
          end: created.end,
          venueId: created.venueId,
          venueName: created.venue.name,
          picks: created._count.picks,
          checkIns: created._count.checkIns,
        },
      };
    });
    if (result.error) return NextResponse.json({ error: result.error }, { status: result.status });
    for (const path of ["/organizer", "/agenda", "/home", "/map", "/recap"]) revalidatePath(path);
    return NextResponse.json({ session: result.session }, { status: result.status });
  } catch {
    console.error("Session creation failed");
    return NextResponse.json({ error: "Could not save the session. Please retry." }, { status: 500 });
  }
}
