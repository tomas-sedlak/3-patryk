import { VerifyEmail } from "./VerifyEmail";

export default function VerifyEmailPage() {
  return (
    <main className="mx-auto max-w-lg space-y-5">
      <header>
        <p className="text-sm text-[var(--muted)]">Email verification</p>
        <h1 className="display mt-2 text-3xl font-bold">Continue to Daypath</h1>
        <p className="mt-3 text-[var(--muted)]">Confirm below to finish signing in. Your link can be used once and expires after 15 minutes.</p>
      </header>
      <VerifyEmail />
    </main>
  );
}
