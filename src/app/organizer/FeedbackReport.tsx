'use client';
import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { FeedbackSession, FeedbackResponse } from "@/lib/feedback-report";
import { summarizeSessionFeedback, filterFeedback } from "@/lib/feedback-report";
import { feedbackCsv } from "@/lib/organizer";

export interface FeedbackReportProps {
  sessions: FeedbackSession[];
  responses: FeedbackResponse[];
}

export const FeedbackReport: React.FC<FeedbackReportProps> = ({ sessions, responses }) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Filter state – stored as strings for easy binding to <select> / <input>
  const [sessionFilter, setSessionFilter] = useState<string>(""); // "" => all, otherwise "session:<id>"
  const [ratingFilter, setRatingFilter] = useState<string>(""); // "" => all, otherwise "1","2","3"
  const [queryFilter, setQueryFilter] = useState<string>("");

  // Derive nullable filter values used by the helper
  const sessionId = sessionFilter.startsWith("session:") ? sessionFilter.slice(8) : null;
  const rating = ratingFilter ? Number(ratingFilter) as 1 | 2 | 3 : null;
  const query = queryFilter.trim() || "";

  // Global session overview – unchanged by any UI interaction
  const sessionSummaries = summarizeSessionFeedback(sessions, responses);

  // Apply filters to the response list
  const filteredResponses = filterFeedback(responses, {
    sessionId,
    rating,
    query,
  });

  const handleRefresh = () => {
    startTransition(() => {
      router.refresh();
    });
  };

  const handleExport = () => {
    if (!filteredResponses.length) return;
    const csv = feedbackCsv(filteredResponses, sessions);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    // Fixed filename as per specification
    a.download = "daypath-feedback.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Revoke after a short timeout to ensure the download completes
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const clearFilters = () => {
    setSessionFilter("");
    setRatingFilter("");
    setQueryFilter("");
  };

  const totalValidRatings = responses.filter(r => [1,2,3].includes(r.rating)).length;

  return (
    <section aria-labelledby="feedback-report-heading" className="panel space-y-4 p-4">
      <h2 id="feedback-report-heading" className="text-xl font-semibold mb-4">
        Feedback review
      </h2>

      {/* Explanatory text */}
      <p className="mb-4 text-sm">
        Ratings use a 1–3 scale. 1 = needs attention, 2 = neutral, 3 = positive.
      </p>

      {/* Controls */}
      <div className="grid sm:grid-cols-2 gap-4 mb-6 items-center">
        {/* Session filter */}
        <label className="flex flex-col">
          <span className="text-sm font-medium mb-1">Session feedback filter</span>
          <select
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            className="input"
          >
            <option value="">All sessions</option>
            {sessions.map((s) => (
              <option key={s.id} value={`session:${s.id}`}> {s.title} </option>
            ))}
          </select>
        </label>

        {/* Rating filter */}
        <label className="flex flex-col">
          <span className="text-sm font-medium mb-1">Feedback rating</span>
          <select
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
            className="input"
          >
            <option value="">All ratings</option>
            <option value="1">Needs attention (1)</option>
            <option value="2">Neutral (2)</option>
            <option value="3">Positive (3)</option>
          </select>
        </label>

        {/* Search */}
        <label className="flex flex-col sm:col-span-2">
          <span className="text-sm font-medium mb-1">Search feedback comments</span>
          <input
            type="search"
            placeholder="Enter keyword…"
            value={queryFilter}
            onChange={(e) => setQueryFilter(e.target.value)}
            className="input"
          />
        </label>

        {/* Action group */}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button
            type="button"
            onClick={clearFilters}
            className="btn btn-ghost text-sm disabled:opacity-50"
          >
            Clear feedback filters
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={filteredResponses.length === 0}
            className="btn btn-teal text-sm disabled:opacity-50"
          >
            Export filtered feedback
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isPending}
            className="btn btn-ghost text-sm disabled:opacity-50"
          >
            {isPending ? "Refreshing…" : "Refresh feedback"}
          </button>
        </div>
      </div>

      {/* Session overview */}
      <div className="mb-6">
        <h3 className="text-lg font-medium mb-2">Session overview</h3>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sessionSummaries.map((summary) => (
            <div key={summary.sessionId} className="rounded-xl border border-[var(--line)] p-3 min-w-0">
              <h4 className="font-semibold mb-1 break-words">{summary.title}</h4>
              <p className="text-sm mb-1">{summary.total} responses</p>
              <p className="text-sm mb-1">
                Average: {summary.average !== null ? `${summary.average.toFixed(1)} / 3` : "No ratings yet"}
              </p>
              <p className="text-sm">
                Positive: {summary.positive} | Neutral: {summary.neutral} | Needs attention: {summary.negative}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Feedback count */}
      <p role="status" className="mb-2 text-sm">
        Showing {filteredResponses.length} of {totalValidRatings} valid ratings ({responses.length} total feedback entries).
      </p>

      {/* Response list */}
      {filteredResponses.length ? (
        <div className="grid sm:grid-cols-2 gap-4">
          {filteredResponses.map((r) => {
            const session = sessions.find((s) => s.id === r.sessionId);
            const title = session ? session.title : "Unknown session";
            const ratingText =
              r.rating === 1
                ? "Needs attention"
                : r.rating === 2
                ? "Neutral"
                : r.rating === 3
                ? "Positive"
                : "No rating";
            return (
              <div key={r.id} className="rounded-xl border border-[var(--line)] p-3 min-w-0 space-y-1">
                <h4 className="font-medium break-words">{title}</h4>
                <p className="text-sm">Rating: {ratingText} ({r.rating ?? "–"})</p>
                <p className="text-sm break-words">
                  Comment: {r.comment?.trim() ? r.comment : "No comment provided"}
                </p>
                <p className="text-xs text-[var(--muted)]">
                  Submitted: <time dateTime={r.createdAt}>{r.createdAt}</time> (UTC)
                </p>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-center text-[var(--muted)] mt-8">
          {responses.length === 0 ? "No feedback received yet." : "No feedback matches these filters."}
        </p>
      )}
    </section>
  );
};
