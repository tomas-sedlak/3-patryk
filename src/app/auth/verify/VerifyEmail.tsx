"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
function readToken() { return new URLSearchParams(window.location.hash.slice(1)).get("token") ?? ""; }

export function VerifyEmail() {
  const token = useSyncExternalStore(subscribe, readToken, () => "");
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function confirm() {
    if (pending || !token) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/auth/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "We could not complete sign-in. Please request a new link.");
      if (!["/home", "/organizer", "/staff/scan", "/speaker/main"].includes(data.redirect)) throw new Error("We could not complete sign-in. Please request a new link.");
      window.history.replaceState(null, "", "/auth/verify");
      router.replace(data.redirect);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We could not complete sign-in. Please try again.");
      setPending(false);
    }
  }
  return (
    <section className="panel space-y-4 p-5">
      {!token && <p className="text-sm text-[var(--muted)]">Open the complete sign-in link from your email, or request a new one.</p>}
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
      <button type="button" className="btn btn-primary w-full" disabled={pending || !token} onClick={confirm}>{pending ? "Signing in…" : "Continue"}</button>
      <Link href="/" className="btn btn-ghost w-full">Request a new link</Link>
    </section>
  );
}
