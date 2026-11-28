"use client";

export function TicketClient({
  qr,
  token,
  checkedInAt,
  eventName,
  eventDate,
  userName,
  isInternational,
}: {
  qr: string;
  token: string;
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
        <div className="flex items-center justify-between border-b border-[rgba(184,242,74,0.15)] px-5 py-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[var(--accent)]">Daypath</p>
            <p className="display text-xl font-bold">{eventName}</p>
          </div>
          {isInternational && (
            <span className="chip active text-[10px] uppercase tracking-wider">International</span>
          )}
        </div>
        <div className="px-5 py-4">
          <p className="text-sm text-[var(--muted)]">Attendee</p>
          <p className="text-2xl font-semibold">{userName}</p>
          <p className="mt-1 text-sm text-[var(--muted)]">{eventDate}</p>
          {checkedInAt ? (
            <p className="mt-3 text-sm text-[var(--accent)]">Checked in · keepsake unlocked</p>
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
        <a
          className="btn btn-ghost flex-1 text-center"
          href={`https://pay.google.com/gp/v/save/${encodeURIComponent(token.slice(0, 24))}`}
          target="_blank"
          rel="noreferrer"
          title="Demo CTA — wire Google Wallet API for production passes"
        >
          Add to Google Wallet
        </a>
      </div>
      <p className="text-xs text-[var(--muted)]">
        Google Wallet API is optional for the demo; the QR above is the real signed entrance token.
      </p>
    </div>
  );
}
