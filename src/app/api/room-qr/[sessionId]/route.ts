import { NextResponse } from "next/server";
import { createRoomToken } from "@/lib/ticket";
import { qrDataUrl } from "@/lib/qr";
import { prisma } from "@/lib/db";

type Params = { params: Promise<{ sessionId: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { sessionId } = await params;
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: { venue: true },
  });
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const token = await createRoomToken(sessionId);
  const qr = await qrDataUrl(token);
  return NextResponse.json({
    token,
    qr,
    session: { id: session.id, title: session.title, room: session.venue.name },
  });
}
