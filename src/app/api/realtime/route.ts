import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { RealtimeEvent } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Read persisted state so updates reach clients connected to any Worker isolate. */
export async function GET(request: Request) {
  if (!await getSessionUser()) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const channels = [...new Set((params.get("channels") ?? "").split(",").filter(Boolean))];
  if (channels.length === 0 || channels.length > 8 || channels.some((channel) => channel !== "gallery" && !/^deck:[a-zA-Z0-9_-]{1,128}$/.test(channel))) {
    return Response.json({ error: "Choose valid live channels." }, { status: 400 });
  }
  const events: RealtimeEvent[] = [];
  const since = params.get("since");
  const sinceDate = since ? new Date(since) : null;
  if (sinceDate && !Number.isFinite(sinceDate.getTime())) return Response.json({ error: "Invalid live update cursor." }, { status: 400 });
  if (channels.includes("gallery")) {
    const photos = await prisma.photo.findMany({
      where: { approved: true, ...(sinceDate ? { createdAt: { gte: sinceDate } } : {}) },
      orderBy: { createdAt: "desc" }, take: 100,
      select: { id: true, url: true, caption: true, createdAt: true },
    });
    for (const photo of photos.reverse()) events.push({
      channel: "gallery", type: "gallery", data: { ...photo, createdAt: photo.createdAt.toISOString() },
    });
  }
  const sessionIds = channels.filter((channel) => channel.startsWith("deck:")).map((channel) => channel.slice(5));
  if (sessionIds.length) {
    const states = await prisma.deckState.findMany({ where: { sessionId: { in: sessionIds } } });
    for (const state of states) events.push({
      channel: `deck:${state.sessionId}`, type: "deck",
      data: { sessionId: state.sessionId, index: state.currentIndex, isLive: state.isLive, updatedAt: state.updatedAt.toISOString() },
    });
  }
  return Response.json({ events }, { headers: { "Cache-Control": "private, no-store" } });
}
