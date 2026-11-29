import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getEvent } from "@/lib/event";
import { RegisterForm } from "@/components/RegisterForm";

function formatEventDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return date;
  const [, year, month, day] = match;
  const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(parsed);
}

export default async function LandingPage() {
  const user = await getSessionUser();
  if (user) {
    if (user.role === "staff") redirect("/staff/scan");
    if (user.role === "speaker") redirect("/speaker/main");
    if (user.role === "organizer") redirect("/organizer");
    redirect("/home");
  }

  const event = await getEvent();

  return (
    <main className="fade-up">
      <div className="mb-6 pt-2">
        <p className="mb-3 text-xs font-semibold font-medium text-[var(--accent-2)]">
          {formatEventDate(event.date)}
        </p>
        <h1 className="display break-words text-3xl font-semibold leading-tight sm:text-4xl">
          {event.name}
        </h1>
        <p className="mt-3 max-w-md text-base text-[var(--muted)]">
          Daypath is your badge, personal agenda, live slides, and crowd gallery — in the browser.
        </p>
      </div>
      <RegisterForm />
    </main>
  );
}
