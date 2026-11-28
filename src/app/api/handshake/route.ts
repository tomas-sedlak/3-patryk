import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { createHandshakeToken } from "@/lib/ticket";
import { qrDataUrl } from "@/lib/qr";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const token = await createHandshakeToken(user.id);
  const qr = await qrDataUrl(token, 240);
  return NextResponse.json({ token, qr, user });
}
