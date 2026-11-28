import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { publish } from "@/lib/realtime";
import { sendPushToUser } from "@/lib/push";
import { getEventConfig } from "@/lib/event";

type Params = { params: Promise<{ sessionId: string }> };

export async function POST(req: Request, { params }: Params) {
  const user = await getSessionUser();
  if (!user || !["speaker", "organizer"].includes(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { sessionId } = await params;
  const body = await req.json();
  const { action, index } = body as {
    action: "live" | "end" | "next" | "prev" | "goto";
    index?: number;
  };

  const deck = await prisma.deck.findUnique({ where: { sessionId } });
  const slides = JSON.parse(deck?.slides || "[]") as string[];
  let state = await prisma.deckState.findUnique({ where: { sessionId } });
  if (!state) {
    state = await prisma.deckState.create({
      data: { sessionId, currentIndex: 0, isLive: false },
    });
  }

  let currentIndex = state.currentIndex;
  let isLive = state.isLive;

  if (action === "live") {
    isLive = true;
    currentIndex = 0;
  } else if (action === "end") {
    isLive = false;
  } else if (action === "next") {
    currentIndex = Math.min(currentIndex + 1, Math.max(slides.length - 1, 0));
  } else if (action === "prev") {
    currentIndex = Math.max(currentIndex - 1, 0);
  } else if (action === "goto" && typeof index === "number") {
    currentIndex = Math.max(0, Math.min(index, Math.max(slides.length - 1, 0)));
  }

  const updated = await prisma.deckState.update({
    where: { sessionId },
    data: { currentIndex, isLive },
  });

  publish({
    channel: `deck:${sessionId}`,
    type: "deck",
    data: {
      sessionId,
      index: updated.currentIndex,
      isLive: updated.isLive,
      updatedAt: updated.updatedAt.toISOString(),
    },
  });

  if (action === "live") {
    const session = await prisma.session.findUnique({
      where: { id: sessionId },
      include: { venue: true },
    });
    if (session) {
      const config = await getEventConfig();
      const bodyText = (config.pushTemplates.slidesLive || "Slides are live for {{title}}")
        .replace("{{title}}", session.title)
        .replace("{{room}}", session.venue.name);

      let targets: string[] = [];
      if (session.parallelGroup) {
        const picks = await prisma.agendaPick.findMany({ where: { sessionId } });
        targets = picks.map((p) => p.userId);
      } else {
        const users = await prisma.user.findMany({
          where: { role: { in: ["attendee", "guest"] } },
          select: { id: true },
        });
        targets = users.map((u) => u.id);
      }
      for (const uid of targets) {
        await sendPushToUser(uid, {
          title: "Slides are live",
          body: bodyText,
          url: `/live/${sessionId}`,
        });
      }
    }
  }

  return NextResponse.json({ ok: true, state: updated, slideCount: slides.length });
}
