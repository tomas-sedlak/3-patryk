import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { storeImage, uploadExtension } from "@/lib/storage";

type Params = { params: Promise<{ sessionId: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { sessionId } = await params;
  const deck = await prisma.deck.findUnique({ where: { sessionId } });
  const state = await prisma.deckState.findUnique({ where: { sessionId } });
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: { venue: true },
  });
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json({
    session,
    deck: deck
      ? { ...deck, slides: JSON.parse(deck.slides || "[]") as string[] }
      : { title: session.title, slides: [] as string[] },
    state: state || { currentIndex: 0, isLive: false, updatedAt: new Date().toISOString() },
  });
}

export async function POST(req: Request, { params }: Params) {
  const user = await getSessionUser();
  if (!user || !["speaker", "organizer"].includes(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { sessionId } = await params;
  const session = await prisma.session.findUnique({ where: { id: sessionId } });
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const form = await req.formData();
  const files = form.getAll("slides").filter((f): f is File => f instanceof File);
  if (files.length === 0) {
    return NextResponse.json({ error: "No slides" }, { status: 400 });
  }

  if (files.length > 50 || files.reduce((total, file) => total + file.size, 0) > 50_000_000 || files.some((file) => file.size > 5_000_000 || !uploadExtension(file.type))) {
    return NextResponse.json({ error: "Upload at most 50 PNG, JPEG or WebP slides, up to 5 MB each and 50 MB total." }, { status: 400 });
  }

  const paths: string[] = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    paths.push(await storeImage(file, "slides"));
  }

  const deck = await prisma.deck.upsert({
    where: { sessionId },
    create: {
      sessionId,
      title: `${session.title} slides`,
      slides: JSON.stringify(paths),
    },
    update: { slides: JSON.stringify(paths) },
  });

  await prisma.deckState.upsert({
    where: { sessionId },
    create: { sessionId, currentIndex: 0, isLive: false },
    update: { currentIndex: 0, isLive: false },
  });

  return NextResponse.json({
    ok: true,
    deck: { ...deck, slides: paths },
  });
}
