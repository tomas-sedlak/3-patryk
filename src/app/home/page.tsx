import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getNowNext, getEvent } from "@/lib/event";
import { EventNoticeBanner } from "@/components/EventNoticeBanner";
import { noticeFromConfig } from "@/lib/event-notice";
import { InstallHint } from "@/components/InstallHint";
import { PushOptIn } from "@/components/PushOptIn";
import { HelpButton } from "@/components/HelpButton";

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) redirect("/");

  const [{ now, current, next, needsBreakoutPick }, event] = await Promise.all([
    getNowNext(user.id),
    getEvent(),
  ]);

  return (
    <main className="fade-up space-y-5">
      <header>
        <p className="text-xs uppercase tracking-[0.25em] text-[var(--accent-2)]">
          {event.name}
        </p>
        <h1 className="display mt-1 text-4xl font-bold">Hey, {user.name.split(" ")[0]}</h1>
        <p className="mt-1 text-[var(--muted)]">
          Demo clock <span className="text-[var(--accent)]">{now}</span>
          {user.isInternational ? " · International guest" : ""}
        </p>
      </header>

      <EventNoticeBanner initialNotice={noticeFromConfig(event.config)} />

      <InstallHint />

      <section className="panel relative overflow-hidden p-5">
        <div className="absolute -right-8 -top-8 size-32 rounded-full bg-[rgba(184,242,74,0.08)] blur-2xl" />
        <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
          <span className="pulse-dot" /> Now / Next
        </div>
        {current ? (
          <div>
            <p className="text-sm text-[var(--accent)]">Happening now</p>
            <h2 className="display text-2xl font-bold">{current.title}</h2>
            <p className="text-[var(--muted)]">
              {current.start}–{current.end} · {current.venue.name}
            </p>
            <Link href={`/live/${current.id}`} className="btn btn-primary mt-4">
              Follow live slides
            </Link>
          </div>
        ) : next ? (
          <div>
            <p className="text-sm text-[var(--accent-2)]">Up next</p>
            <h2 className="display text-2xl font-bold">{next.title}</h2>
            <p className="text-[var(--muted)]">
              {next.start}–{next.end} · {next.venue.name}
            </p>
            <Link href="/map" className="btn btn-teal mt-4">
              Show on map
            </Link>
          </div>
        ) : (
          <p className="text-[var(--muted)]">You’re clear for now — explore the gallery.</p>
        )}
        {needsBreakoutPick && (
          <div className="mt-4 rounded-xl border border-[rgba(255,176,32,0.35)] bg-[rgba(255,176,32,0.08)] p-3 text-sm text-[var(--warn)]">
            Parallel breakouts overlap —{" "}
            <Link href="/agenda" className="underline">
              Build My Day
            </Link>{" "}
            to pick one.
          </div>
        )}
      </section>

      <PushOptIn />

      <section className="grid grid-cols-2 gap-3">
        <Link href="/ticket" className="panel p-4 transition hover:border-[rgba(184,242,74,0.4)]">
          <p className="text-xs text-[var(--muted)]">Entrance</p>
          <p className="mt-1 font-semibold">Wallet ticket</p>
        </Link>
        <Link href="/gallery" className="panel p-4 transition hover:border-[rgba(184,242,74,0.4)]">
          <p className="text-xs text-[var(--muted)]">Crowd</p>
          <p className="mt-1 font-semibold">Live gallery</p>
        </Link>
        <Link href="/agenda" className="panel p-4 transition hover:border-[rgba(184,242,74,0.4)]">
          <p className="text-xs text-[var(--muted)]">Schedule</p>
          <p className="mt-1 font-semibold">Build My Day</p>
        </Link>
        <Link href="/profile" className="panel p-4 transition hover:border-[rgba(184,242,74,0.4)]">
          <p className="text-xs text-[var(--muted)]">Network</p>
          <p className="mt-1 font-semibold">Handshake QR</p>
        </Link>
        <Link href="/map" className="panel p-4 transition hover:border-[rgba(184,242,74,0.4)]">
          <p className="text-xs text-[var(--muted)]">Venue</p>
          <p className="mt-1 font-semibold">Find your room</p>
        </Link>
        <Link href="/recap" className="panel p-4 transition hover:border-[rgba(184,242,74,0.4)]">
          <p className="text-xs text-[var(--muted)]">After</p>
          <p className="mt-1 font-semibold">Your event recap</p>
        </Link>
      </section>

      <HelpButton />
    </main>
  );
}
