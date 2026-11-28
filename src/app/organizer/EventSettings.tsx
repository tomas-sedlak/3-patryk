"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { EventSettings as EventSettingsData } from "@/lib/event-settings";

const inputClass = "input mt-1";

const GENERIC_ERROR = "Could not save event settings. Please try again.";

export function EventSettings({ initialEvent }: { initialEvent: EventSettingsData }) {
  const router = useRouter();
  const [saved, setSaved] = useState<EventSettingsData>(initialEvent);
  const [draft, setDraft] = useState<EventSettingsData>(initialEvent);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/organizer/event", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data?.error === "string" ? data.error : GENERIC_ERROR);
        return;
      }
      if (!data?.event) {
        setError(GENERIC_ERROR);
        return;
      }
      const event = data.event as EventSettingsData;
      setSaved(event);
      setDraft(event);
      setNotice("Event settings saved.");
      router.refresh();
    } catch {
      setError(GENERIC_ERROR);
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="panel p-4">
      <summary className="cursor-pointer text-sm font-semibold">Event settings</summary>
      <p className="mt-2 text-sm text-[var(--muted)]">
        Current: {saved.date} ({saved.timezone})
      </p>
      <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
        <fieldset disabled={pending} className="space-y-4">
          <div className="grid gap-4 text-sm sm:grid-cols-2">
            <label className="block">
              <span className="font-medium">Event name</span>
              <input
                type="text"
                name="name"
                required
                maxLength={120}
                className={inputClass}
                value={draft.name}
                onInput={(e) => setDraft({ ...draft, name: e.currentTarget.value })}
                onChange={(e) => setDraft({ ...draft, name: e.currentTarget.value })}
              />
            </label>
            <label className="block">
              <span className="font-medium">Event date</span>
              <input
                type="date"
                name="date"
                required
                min="1900-01-01"
                max="9999-12-31"
                className={inputClass}
                value={draft.date}
                onInput={(e) => setDraft({ ...draft, date: e.currentTarget.value })}
                onChange={(e) => setDraft({ ...draft, date: e.currentTarget.value })}
              />
            </label>
            <label className="block">
              <span className="font-medium">Timezone</span>
              <input
                type="text"
                name="timezone"
                required
                maxLength={100}
                className={inputClass}
                value={draft.timezone}
                onInput={(e) => setDraft({ ...draft, timezone: e.currentTarget.value })}
                onChange={(e) => setDraft({ ...draft, timezone: e.currentTarget.value })}
              />
              <span className="mt-1 block text-sm text-[var(--muted)]">e.g. Europe/Budapest</span>
            </label>
            <label className="block">
              <span className="font-medium">Map image path</span>
              <input
                type="text"
                name="mapImage"
                required
                maxLength={300}
                className={inputClass}
                value={draft.mapImage}
                onInput={(e) => setDraft({ ...draft, mapImage: e.currentTarget.value })}
                onChange={(e) => setDraft({ ...draft, mapImage: e.currentTarget.value })}
              />
              <span className="mt-1 block text-sm text-[var(--muted)]">Existing local image path</span>
            </label>
          </div>
          <p className="text-sm text-[var(--muted)]">
            Note: updating the current event does not move existing sessions or task deadlines.
          </p>
          <button
            type="submit"
            className="btn btn-teal text-sm disabled:opacity-50"
            disabled={pending}
          >
            {pending ? "Saving…" : "Save event settings"}
          </button>
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-[var(--danger)]">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-[var(--accent-2)]">
            {notice}
          </p>
        )}
      </form>
    </details>
  );
}
