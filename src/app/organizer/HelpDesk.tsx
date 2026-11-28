"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type HelpRequest = { id: string; message: string; resolved: boolean; createdAt: string };
type Filter = "all" | "open" | "resolved";

const AUTO_REFRESH_MS = 30_000;
const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : "Connection lost. Please try again.";

export function HelpDesk({ initialRequests }: { initialRequests: HelpRequest[] }) {
  const [requests, setRequests] = useState<HelpRequest[]>(initialRequests);
  const [filter, setFilter] = useState<Filter>("all");
  const [pending, setPending] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const busyRef = useRef(false);

  const refresh = useCallback(async (source: "manual" | "auto") => {
    if (busyRef.current) return;
    busyRef.current = true;
    setRefreshing(true);
    if (source === "manual") { setError(""); setNotice(""); }
    try {
      const response = await fetch("/api/help", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not load help requests.");
      if (!Array.isArray(data.requests)) throw new Error("The server did not return the request list.");
      const rows: HelpRequest[] = data.requests.map((row: HelpRequest) => ({
        id: row.id, message: row.message, resolved: row.resolved, createdAt: row.createdAt,
      }));
      setRequests(rows);
      if (source === "manual") {
        setNotice(`Refreshed ${rows.length} request${rows.length === 1 ? "" : "s"}.`);
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      busyRef.current = false;
      setRefreshing(false);
    }
  }, []);

  const update = useCallback(async (id: string, resolved: boolean) => {
    if (busyRef.current || pending.includes(id)) return;
    busyRef.current = true;
    setPending((prev) => [...prev, id]);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/help", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, resolved }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not update the request.");
      const row: HelpRequest | undefined = data.request;
      if (!row) throw new Error("The server did not return the updated request.");
      const next: HelpRequest = {
        id: row.id, message: row.message, resolved: row.resolved, createdAt: row.createdAt,
      };
      setRequests((prev) => prev.map((item) => (item.id === next.id ? next : item)));
      setNotice(next.resolved ? "Request resolved." : "Request reopened.");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      busyRef.current = false;
      setPending((prev) => prev.filter((item) => item !== id));
    }
  }, [pending]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh("auto");
    }, AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const openCount = requests.filter((item) => !item.resolved).length;
  const visible = requests.filter((item) =>
    filter === "all" ? true : filter === "open" ? !item.resolved : item.resolved,
  );
  const emptyText =
    filter === "open" ? "No open requests right now."
      : filter === "resolved" ? "No resolved requests yet."
        : "Quiet for now.";

  return (
    <section className="panel space-y-3 p-4" aria-labelledby="help-desk-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="help-desk-heading" className="text-lg font-semibold">Help desk</h2>
        <button type="button" className="btn btn-ghost text-sm disabled:opacity-50"
          disabled={refreshing || pending.length > 0} onClick={() => void refresh("manual")}>
          {refreshing ? "Refreshing…" : "Refresh requests"}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "open", "resolved"] as Filter[]).map((value) => (
          <button key={value} type="button" aria-pressed={filter === value}
            className={`chip min-h-9 text-sm ${filter === value ? "active" : ""}`}
            onClick={() => setFilter(value)}>
            {value === "all" ? "All" : value === "open" ? "Open" : "Resolved"}
          </button>
        ))}
        <span className="text-sm text-[var(--muted)]">
          {openCount} open of {requests.length} loaded
        </span>
      </div>
      {notice && <p role="status" className="text-sm text-[var(--accent-2)]">{notice}</p>}
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
      {visible.length === 0 && <p className="text-sm text-[var(--muted)]">{emptyText}</p>}
      <ul className="space-y-3">
        {visible.map((item) => {
          const isPending = pending.includes(item.id);
          return (
            <li key={item.id}
              className={`min-w-0 rounded-xl border border-[var(--line)] p-3 text-sm ${item.resolved ? "opacity-60" : ""}`}>
              <p className="break-words">{item.message}</p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <time dateTime={item.createdAt} className="break-all text-sm text-[var(--muted)]">
                  {item.createdAt}
                </time>
                <button type="button" className="btn btn-ghost min-h-9 text-sm disabled:opacity-50"
                  disabled={isPending} aria-busy={isPending}
                  onClick={() => void update(item.id, !item.resolved)}>
                  {isPending ? "Saving…" : item.resolved ? "Reopen" : "Resolve"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
