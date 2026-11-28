import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [checkIns, feedback, handshakes, photos, picks, ticket] = await Promise.all([
    prisma.sessionCheckIn.findMany({
      where: { userId: user.id },
      include: { session: { include: { venue: true } } },
    }),
    prisma.feedback.findMany({
      where: { userId: user.id },
      include: { session: true },
    }),
    prisma.handshake.findMany({
      where: { fromUserId: user.id },
      include: { toUser: { select: { name: true, email: true, interests: true } } },
    }),
    prisma.photo.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.agendaPick.findMany({
      where: { userId: user.id },
      include: { session: { include: { venue: true } } },
    }),
    prisma.ticket.findUnique({ where: { userId: user.id } }),
  ]);

  return NextResponse.json({
    user,
    ticket,
    checkIns,
    feedback,
    connections: handshakes.map((h) => ({
      name: h.toUser.name,
      email: h.toUser.email,
      interests: JSON.parse(h.toUser.interests || "[]"),
      at: h.at,
    })),
    photos,
    picks,
  });
}
