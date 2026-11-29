import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

/**
 * Manual attendee check‑in by an organizer.
 * Expects JSON body: { userId: string }
 */
export async function POST(req: Request) {
  // Authentication – only organizers may use this endpoint
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "organizer") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  // Parse and validate JSON body
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  // Reject arrays and ensure payload is an object with a string userId
  if (
    typeof payload !== "object" ||
    payload === null ||
    Array.isArray(payload) ||
    !('userId' in payload) ||
    typeof (payload as Record<string, unknown>)['userId'] !== "string"
  ) {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const data = payload as Record<string, unknown>;
  const rawId = data['userId'] as string;
  const userId = rawId.trim();
  if (!userId) {
    return NextResponse.json({ error: "userId must not be empty." }, { status: 400 });
  }
  if (userId.length > 200) {
    return NextResponse.json({ error: "userId exceeds maximum length of 200 characters." }, { status: 400 });
  }

  try {
    // Find the user together with its ticket
    const targetUser = await prisma.user.findUnique({
      where: { id: userId },
      include: { ticket: true },
    });
    if (!targetUser) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    // Only attendees, guests or speakers may be checked in manually
    const allowedRoles: string[] = ["attendee", "guest", "speaker"];
    if (!allowedRoles.includes(targetUser.role)) {
      return NextResponse.json({ error: "User role cannot be checked in manually." }, { status: 400 });
    }

    if (!targetUser.ticket) {
      // No ticket record – this is a conflict situation
      return NextResponse.json({ error: "User does not have a ticket." }, { status: 409 });
    }

    // Conditional atomic update – only set when not already checked in
    const updateResult = await prisma.ticket.updateMany({
      where: { id: targetUser.ticket.id, checkedInAt: null },
      data: { checkedInAt: new Date() },
    });

    // Re‑read the ticket to obtain the final checkedInAt timestamp
    const finalTicket = await prisma.ticket.findUnique({
      where: { id: targetUser.ticket.id },
    });

    // If we could not obtain a ticket or the check‑in timestamp is missing, treat as a conflict that should be retried
    if (!finalTicket || !finalTicket.checkedInAt) {
      return NextResponse.json({ error: "Check‑in could not be recorded, please try again." }, { status: 409 });
    }

    const already = updateResult.count === 0; // true if we did not perform an update

    // Revalidate pages that depend on attendance data
    for (const path of ["/organizer", "/home", "/ticket", "/recap"]) {
      revalidatePath(path);
    }

    return NextResponse.json({
      attendee: {
        id: targetUser.id,
        checkedInAt: finalTicket.checkedInAt.toISOString(),
      },
      already,
    });
  } catch {
    console.error("Manual check‑in failed");
    return NextResponse.json({ error: "Internal server error. Please try again later." }, { status: 500 });
  }
}
