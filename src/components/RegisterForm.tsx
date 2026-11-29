"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const INTERESTS = ["AI", "Climate", "Product", "Design", "Security", "Startups"];

const DEMOS = [
  { email: "attendee@daypath.dev", label: "Attendee" },
  { email: "guest@daypath.dev", label: "Intl guest" },
  { email: "staff@daypath.dev", label: "Staff" },
  { email: "speaker@daypath.dev", label: "Speaker" },
  { email: "organizer@daypath.dev", label: "Organizer" },
];

export function RegisterForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [isInternational, setIsInternational] = useState(false);
  const [interests, setInterests] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function enter(body: Record<string, unknown>, redirect?: string) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/magic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      const role = data.user.role as string;
      if (redirect) router.push(redirect);
      else if (role === "staff") router.push("/staff/scan");
      else if (role === "speaker") router.push("/speaker/main");
      else if (role === "organizer") router.push("/organizer");
      else router.push("/home");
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
      <form
        className="panel space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          enter({ name, email, isInternational, interests });
        }}
      >
        <div>
          <label htmlFor="registration-name" className="mb-1.5 block text-sm text-[var(--muted)]">Name</label>
          <input
            id="registration-name"
            autoComplete="name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Rivera"
            required
          />
        </div>
        <div>
          <label htmlFor="registration-email" className="mb-1.5 block text-sm text-[var(--muted)]">Email</label>
          <input
            id="registration-email"
            autoComplete="email"
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            required
          />
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={isInternational}
            onChange={(e) => setIsInternational(e.target.checked)}
            className="size-4 accent-[var(--accent)]"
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
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
        {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
        <button className="btn btn-primary w-full" disabled={loading}>
          {loading ? "Entering…" : "Get my Daypath"}
        </button>
      </form>

      <div>
        <p className="mb-2 text-center text-xs font-medium text-[var(--muted)]">
          Demo jump-in
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {DEMOS.map((d) => (
            <button
              key={d.email}
              type="button"
              className="btn btn-ghost text-xs"
              disabled={loading}
              onClick={() => enter({ demoEmail: d.email })}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
