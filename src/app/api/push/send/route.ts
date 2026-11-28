import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { broadcastPush, sendPushToUser } from "@/lib/push";
import { prisma } from "@/lib/db";
import { getEventConfig } from "@/lib/event";

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user || !["organizer", "speaker", "staff"].includes(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const {
    title,
    message,
    url = "/home",
    mode = "broadcast",
    sessionId,
  } = body as {
    title?: string;
    message?: string;
    url?: string;
    mode?: "broadcast" | "session" | "self";
    sessionId?: string;
  };

  if (mode === "self") {
    const r = await sendPushToUser(user.id, {
      title: title || "Daypath",
      body: message || "Test notification",
      url,
    });
    return NextResponse.json({ ok: true, ...r });
  }

  if (mode === "session" && sessionId) {
    const session = await prisma.session.findUnique({
      where: { id: sessionId },
      include: { venue: true },
    });
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });

    const config = await getEventConfig();
    const template = config.pushTemplates.sessionSoon || "{{title}} — {{room}}";
    const text =
      message ||
      template.replace("{{title}}", session.title).replace("{{room}}", session.venue.name);

    let targets: { id: string }[] = [];
    if (session.parallelGroup) {
      const picks = await prisma.agendaPick.findMany({
        where: { sessionId: session.id },
        select: { userId: true },
      });
      targets = picks.map((p) => ({ id: p.userId }));
    } else {
      targets = await prisma.user.findMany({
        where: { role: { in: ["attendee", "guest"] } },
        select: { id: true },
      });
    }

    let sent = 0;
    for (const t of targets) {
      const r = await sendPushToUser(t.id, {
        title: title || "Up next",
        body: text,
        url: `/live/${session.id}`,
      });
      sent += r.sent;
    }
    return NextResponse.json({ ok: true, sent, targets: targets.length });
  }

  const sent = await broadcastPush({
    title: title || "TECH FORWARD",
    body: message || "Update from organizers",
    url,
  });
  return NextResponse.json({ ok: true, sent });
}
