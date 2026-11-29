import { redirect } from "next/navigation";
import { getSessionUser, ensureTicket } from "@/lib/auth";
import { getEntranceQrValue } from "@/lib/ticket";
import { qrDataUrl } from "@/lib/qr";
import { getEvent } from "@/lib/event";
import { TicketClient } from "./TicketClient";

export default async function TicketPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");

  const [ticket, event] = await Promise.all([ensureTicket(user.id), getEvent()]);
  const token = await getEntranceQrValue(ticket.id);
  const qr = await qrDataUrl(token, 300);

  return (
    <main className="fade-up space-y-5">
      <header>
        <p className="text-xs font-medium text-[var(--accent-2)]">Entrance</p>
        <h1 className="display text-3xl font-bold">Your pass</h1>
      </header>
      <TicketClient
        qr={qr}
        token={token}
        checkedInAt={ticket.checkedInAt?.toISOString() ?? null}
        eventName={event.name}
        eventDate={event.date}
        userName={user.name}
        isInternational={user.isInternational}
      />
    </main>
  );
}
