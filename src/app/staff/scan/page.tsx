import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { Scanner } from "./Scanner";

export default async function StaffScanPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");

  return (
    <main className="fade-up space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[var(--accent-2)]">Staff</p>
          <h1 className="display text-4xl font-bold">Scan</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Entrance tickets, handshake cards, or room check-in codes.
          </p>
        </div>
        <Link href="/home" className="btn btn-ghost text-xs">
          Home
        </Link>
      </header>
      <Scanner canEntrance={["staff", "organizer"].includes(user.role)} />
    </main>
  );
}
