import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { RegisterForm } from "@/components/RegisterForm";

export default async function LandingPage() {
  const user = await getSessionUser();
  if (user) {
    if (user.role === "staff") redirect("/staff/scan");
    if (user.role === "speaker") redirect("/speaker/main");
    if (user.role === "organizer") redirect("/organizer");
    redirect("/home");
  }

  return (
    <main className="fade-up">
      <div className="mb-10 pt-6">
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.28em] text-[var(--accent-2)]">
          12 May 2027 · ~200 attendees
        </p>
        <h1 className="display text-5xl font-extrabold leading-[0.95] sm:text-6xl">
          TECH
          <br />
          FORWARD
        </h1>
        <p className="mt-4 max-w-md text-lg text-[var(--muted)]">
          Daypath is your badge, personal agenda, live slides, and crowd gallery — in the browser.
        </p>
      </div>
      <RegisterForm />
    </main>
  );
}
