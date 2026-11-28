import { NextResponse } from "next/server";
import { getSessionUser, ensureTicket } from "@/lib/auth";
import { getEntranceQrValue } from "@/lib/ticket";
import { qrDataUrl } from "@/lib/qr";
import { getEvent } from "@/lib/event";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const ticket = await ensureTicket(user.id);
  const token = await getEntranceQrValue(ticket.id);
  const qr = await qrDataUrl(token);
  const event = await getEvent();

  return NextResponse.json({
    ticket: {
      id: ticket.id,
      checkedInAt: ticket.checkedInAt,
      qr,
      token,
    },
    event: {
      name: event.name,
      date: event.date,
    },
    user,
  });
}
