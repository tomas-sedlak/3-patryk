import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { publish } from "@/lib/realtime";
import { sendPushToUser } from "@/lib/push";
import { getEventConfig } from "@/lib/event";

type Params = { params: Promise<{ sessionId: string }> };

const ACTIONS = ["live", "end", "next", "prev", "goto"] as const;
type Action = (typeof ACTIONS)[number];

export async function POST(req: Request, { params }: Params) {
  const user = await getSessionUser();
  if (!user || !["speaker", "organizer"].includes(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { sessionId } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Malformed JSON body" }, { status: 400 });
  }

  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object" },
      { status: 400 },
    );
  }

  const { action, index } = body as { action?: unknown; index?: unknown };

  if (typeof action !== "string" || !ACTIONS.includes(action as Action)) {
    return NextResponse.json(
      { error: `action must be one of: ${ACTIONS.join(", ")}` },
      { status: 400 },
    );
  }

  if (action === "goto") {
    if (typeof index !== "number" || !Number.isFinite(index) || !Number.isInteger(index)) {
      return NextResponse.json(
        { error: "goto requires index to be a finite integer" },
        { status: 400 },
      );
    }
  }

  const deck = await prisma.deck.findUnique({ where: { sessionId } });
  if (!deck) {
    return NextResponse.json({ error: "Deck not found" }, { status: 404 });
  }

  let slides: string[];
  try {
    const parsed = JSON.parse(deck.slides || "[]");
    if (!Array.isArray(parsed) || parsed.some((s) => typeof s !== "string")) {
      throw new Error("not a string array");
    }
    slides = parsed;
  } catch {
    return NextResponse.json(
      { error: "Deck slides are invalid: expected a JSON array of image paths" },
      { status: 400 },
    );
  }

  if (slides.length === 0) {
    return NextResponse.json(
      { error: "Deck has no slides; upload slides before controlling playback" },
      { status: 400 },
    );
  }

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
  } else if (action === "goto") {
    currentIndex = Math.max(
      0,
      Math.min(index as number, Math.max(slides.length - 1, 0)),
    );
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
