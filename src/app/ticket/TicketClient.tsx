"use client";

export function TicketClient({
  qr,
  checkedInAt,
  eventName,
  eventDate,
  userName,
  isInternational,
}: {
  qr: string;
  checkedInAt: string | null;
  eventName: string;
  eventDate: string;
  userName: string;
  isInternational: boolean;
}) {
  function downloadPass() {
    const a = document.createElement("a");
    a.href = qr;
    a.download = "daypath-ticket.png";
    a.click();
  }

  return (
    <div className="space-y-4">
      <div className="wallet-pass fade-up">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <div>
            <p className="text-xs font-medium text-[var(--accent)]">Daypath</p>
            <p className="display text-xl font-bold">{eventName}</p>
          </div>
          {isInternational && (
            <span className="chip active text-[10px] font-medium">International</span>
          )}
        </div>
        <div className="px-5 py-4">
          <p className="text-sm text-[var(--muted)]">Attendee</p>
          <p className="text-2xl font-semibold">{userName}</p>
          <p className="mt-1 text-sm text-[var(--muted)]">{eventDate}</p>
          {checkedInAt ? (
            <p className="mt-3 text-sm text-[var(--accent)]">Checked in</p>
          ) : (
            <p className="mt-3 text-sm text-[var(--muted)]">Show at the door</p>
          )}
        </div>
        <div className="flex justify-center bg-white p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Entrance QR" className="size-56" />
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <button className="btn btn-primary flex-1" onClick={downloadPass}>
          Save pass image
        </button>
      </div>
    </div>
  );
}
