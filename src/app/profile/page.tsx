import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { createHandshakeToken } from "@/lib/ticket";
import { qrDataUrl } from "@/lib/qr";
import { ProfileClient } from "./ProfileClient";
import { PushOptIn } from "@/components/PushOptIn";

export default async function ProfilePage() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  const token = await createHandshakeToken(user.id);
  const qr = await qrDataUrl(token, 240);

  return (
    <main className="fade-up space-y-5">
      <header>
        <p className="text-xs uppercase tracking-[0.25em] text-[var(--accent-2)]">Profile</p>
        <h1 className="display text-4xl font-bold">{user.name}</h1>
        <p className="text-[var(--muted)]">
          {user.email}
          {user.isInternational ? " · International guest" : ""}
        </p>
      </header>

      <section className="panel p-5 text-center">
        <p className="mb-3 text-sm text-[var(--muted)]">
          Handshake QR — different from your entrance ticket
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="Handshake QR" className="mx-auto rounded-xl bg-white p-3" />
        <p className="mt-3 text-xs text-[var(--muted)]">
          Interests: {user.interests.length ? user.interests.join(", ") : "None yet"}
        </p>
      </section>

      <PushOptIn />
      <ProfileClient />
    </main>
  );
}
