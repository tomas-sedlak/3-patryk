"use client";

import { useState } from "react";

const INTERESTS = ["AI", "Climate", "Product", "Design", "Security", "Startups"];

export function RegisterForm() {
  const [mode, setMode] = useState<"register" | "signin">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [isInternational, setIsInternational] = useState(false);
  const [interests, setInterests] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function enter() {
    if (loading) return;
    setLoading(true);
    setError("");
    setSent(false);
    try {
      const res = await fetch("/api/auth/magic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "register" ? { mode, name, email, isInternational, interests } : { mode, email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  function toggleInterest(tag: string) {
    setInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  }

  return (
    <div className="space-y-6">
      <fieldset className="flex flex-wrap gap-3" disabled={loading}>
        <legend className="mb-2 text-sm text-[var(--muted)]">Join the event or return to your account</legend>
        {([['register', 'Register'], ['signin', 'Sign in']] as const).map(([value, label]) => (
          <label key={value} className="flex items-center gap-2 text-sm">
            <input type="radio" name="registration-mode" checked={mode === value} onChange={() => { setMode(value); setSent(false); setError(""); }} />
            {label}
          </label>
        ))}
      </fieldset>
      <form
        className="panel space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          enter();
        }}
      >
        {mode === "register" && <div>
          <label htmlFor="registration-name" className="mb-1.5 block text-sm text-[var(--muted)]">Name</label>
          <input
            id="registration-name"
            autoComplete="name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Lucia Nováková"
            maxLength={120}
            disabled={loading}
            required
          />
        </div>}
        <div>
          <label htmlFor="registration-email" className="mb-1.5 block text-sm text-[var(--muted)]">Email</label>
          <input
            id="registration-email"
            autoComplete="email"
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="lucia.novakova@example.com"
            required
            disabled={loading}
          />
        </div>
        {mode === "register" && <><label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={isInternational}
            onChange={(e) => setIsInternational(e.target.checked)}
            className="size-4 accent-[var(--accent)]"
            disabled={loading}
          />
          I’m an international guest
        </label>
        <div>
          <p className="mb-2 text-sm text-[var(--muted)]">Interests</p>
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map((tag) => (
              <button
                key={tag}
                type="button"
                aria-pressed={interests.includes(tag)}
                className={`chip ${interests.includes(tag) ? "active" : ""}`}
                onClick={() => toggleInterest(tag)}
                disabled={loading}
              >
                {tag}
              </button>
            ))}
          </div>
        </div></>}
        <p className="text-sm text-[var(--muted)]">We’ll email you a secure sign-in link. No password needed.</p>
        {sent && <p role="status" className="text-sm text-[var(--success)]">Check your email for your sign-in link. It expires in 15 minutes. Wait a minute before requesting another.</p>}
        {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
        <button className="btn btn-primary w-full" disabled={loading}>
          {loading ? "Sending link…" : "Email me a sign-in link"}
        </button>
      </form>

    </div>
  );
}
