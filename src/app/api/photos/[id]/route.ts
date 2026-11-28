import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const user = await getSessionUser();
  if (!user || !["organizer", "staff"].includes(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const { approved } = await req.json();
  const photo = await prisma.photo.update({
    where: { id },
    data: { approved: Boolean(approved) },
  });
  return NextResponse.json({ ok: true, photo });
}
