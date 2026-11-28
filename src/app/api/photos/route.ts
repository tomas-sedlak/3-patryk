import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { publish } from "@/lib/realtime";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const all = searchParams.get("all") === "1";
  const user = await getSessionUser();

  const where =
    all && user && ["organizer", "staff"].includes(user.role)
      ? {}
      : { approved: true };

  const photos = await prisma.photo.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: { user: { select: { name: true } } },
    take: 100,
  });

  return NextResponse.json({ photos });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const recent = await prisma.photo.count({
    where: {
      userId: user.id,
      createdAt: { gte: new Date(Date.now() - 60_000) },
    },
  });
  if (recent >= 8) {
    return NextResponse.json({ error: "Slow down — rate limited" }, { status: 429 });
  }

  const form = await req.formData();
  const file = form.get("photo");
  const caption = (form.get("caption") as string) || null;
  const sessionId = (form.get("sessionId") as string) || null;

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No photo" }, { status: 400 });
  }
  if (file.size > 3_500_000) {
    return NextResponse.json({ error: "Max ~3MB" }, { status: 400 });
  }

  const dir = join(process.cwd(), "public", "uploads", "photos");
  await mkdir(dir, { recursive: true });
  const ext = file.type.includes("png") ? "png" : "jpg";
  const name = `${Date.now()}-${user.id.slice(0, 6)}.${ext}`;
  const buf = Buffer.from(await file.arrayBuffer());
  await writeFile(join(dir, name), buf);
  const url = `/uploads/photos/${name}`;

  const live = await prisma.deckState.findFirst({ where: { isLive: true } });
  const tiedSession = sessionId || live?.sessionId || null;

  const photo = await prisma.photo.create({
    data: {
      userId: user.id,
      url,
      caption,
      sessionId: tiedSession,
      approved: true,
    },
  });

  publish({
    channel: "gallery",
    type: "gallery",
    data: {
      id: photo.id,
      url: photo.url,
      caption: photo.caption,
      createdAt: photo.createdAt.toISOString(),
    },
  });

  return NextResponse.json({ ok: true, photo });
}
