import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { randomUUID } from "node:crypto";
import { validateVenueInput, duplicateVenueName } from "@/lib/venue-management";
import { hasDatabaseConstraint } from "@/lib/database-constraints";

/**
 * Shared logic for POST (create) and PATCH (update) requests.
 * `updating` indicates a PATCH operation.
 */
async function save(req: Request, updating = false) {
  const user = await getSessionUser();
  if (!user || user.role !== "organizer") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Parse JSON body
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  // Basic validation of venue fields
  const parsed = validateVenueInput(body);
  if (parsed.error !== undefined) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const value = parsed.value;

  // For PATCH we also need a valid id coming from the payload.
  let id: string | undefined;
  if (updating) {
    const rawId = (body as Record<string, unknown>).id;
    if (typeof rawId !== "string") {
      return NextResponse.json({ error: "Venue id must be a string." }, { status: 400 });
    }
    const trimmedId = rawId.trim();
    if (trimmedId.length === 0) {
      return NextResponse.json({ error: "Venue id must be a non‑empty string." }, { status: 400 });
    }
    if (trimmedId.length > 200) {
      return NextResponse.json({ error: "Venue id must be at most 200 characters long." }, { status: 400 });
    }
    id = trimmedId;
  }

  try {
    // Friendly preflight checks; the database trigger also guards concurrent saves.
    const result = await (async () => {
      const event = await prisma.event.findFirst();
      if (!event) return { status: 404, error: "Event not found." };

      // Load all venues for duplicate‑name checking (event‑scoped)
      const existingVenues = await prisma.venue.findMany({
        where: { eventId: event.id },
        select: { id: true, name: true },
      });

      if (updating) {
        // Ensure the venue belongs to the current event.
        const current = await prisma.venue.findFirst({
          where: { id, eventId: event.id },
        });
        if (!current) return { status: 404, error: "Venue not found or not owned by this event." };

        // Duplicate name check, excluding the venue being edited.
        if (duplicateVenueName(value.name, existingVenues, current.id)) {
          return { status: 409, error: "A room with this name already exists." };
        }

        const updated = await prisma.venue.update({
          where: { id },
          data: {
            name: value.name,
            mapX: value.mapX,
            mapY: value.mapY,
          },
          select: { id: true, name: true, mapX: true, mapY: true },
        });
        return { status: 200, venue: updated };
      } else {
        // POST – create a new venue (id generated server‑side).
        if (duplicateVenueName(value.name, existingVenues)) {
          return { status: 409, error: "A room with this name already exists." };
        }
        const created = await prisma.venue.create({
          data: {
            id: randomUUID(),
            eventId: event.id,
            name: value.name,
            mapX: value.mapX,
            mapY: value.mapY,
          },
          select: { id: true, name: true, mapX: true, mapY: true },
        });
        return { status: 201, venue: created };
      }
    })();

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    // Revalidate pages that depend on venue data.
    for (const path of ["/organizer", "/map", "/agenda", "/home", "/recap"]) {
      revalidatePath(path);
    }
    const responseStatus = result.status;
    return NextResponse.json({ venue: result.venue }, { status: responseStatus });
  } catch (e) {
    if (hasDatabaseConstraint(e, "daypath_venue_name_conflict")) {
      return NextResponse.json({ error: "A room with this name already exists." }, { status: 409 });
    }
    console.error("room save failed:", e);
    return NextResponse.json({ error: "Could not save the venue. Please retry." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  return save(req, false);
}

export async function PATCH(req: Request) {
  return save(req, true);
}
