import type { OrganizerTask, TaskPhase, TaskStatus } from "./tasks";
import type { FeedbackResponse, FeedbackSession } from "./feedback-report";

export type OrganizerAttendee = {
  id: string;
  name: string;
  email: string;
  role: string;
  isInternational: boolean;
  checkedInAt: string | null;
  sessionTitles: string[];
};

export type OrganizerSession = {
  id: string;
  title: string;
  start: string;
  end: string;
  venueId: string;
  venueName: string;
  picks: number;
  checkIns: number;
};

type SessionEdit = Pick<OrganizerSession, "id" | "title" | "start" | "end" | "venueId">;

export function validateSessionEdit(input: unknown):
  | { value: SessionEdit; error?: never }
  | { error: string; value?: never } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "A session update is required." };
  }
  const body = input as Record<string, unknown>;
  const { id, title, start, end, venueId } = body;
  if (typeof id !== "string" || !id || typeof venueId !== "string" || !venueId) {
    return { error: "Select a session and a room." };
  }
  if (typeof title !== "string" || !title.trim() || title.trim().length > 200) {
    return { error: "Use a session title between 1 and 200 characters." };
  }
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (typeof start !== "string" || typeof end !== "string" || !time.test(start) || !time.test(end)) {
    return { error: "Use valid times in HH:MM format." };
  }
  if (start >= end) {
    return { error: "The session must end after it starts, on the same day." };
  }
  return { value: { id, title: title.trim(), start, end, venueId } };
}

export function roomClashes(
  edit: SessionEdit,
  sessions: Pick<OrganizerSession, "id" | "venueId" | "start" | "end" | "title">[],
) {
  return sessions.filter((session) =>
    session.id !== edit.id && session.venueId === edit.venueId &&
    session.start < edit.end && session.end > edit.start,
  );
}

export function csvCell(value: string) {
  // Spreadsheets must treat attendee-provided values as text, including formulas.
  const safe = /^[=+\-@\t\r\n]/.test(value.trimStart()) || /^[\t\r\n]/.test(value)
    ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function attendeeCsv(attendees: OrganizerAttendee[]) {
  const rows = [
    ["Name", "Email", "Role", "International guest", "Arrival", "Checked in at (UTC)", "Selected sessions"],
    ...attendees.map((attendee) => [
      attendee.name, attendee.email, attendee.role,
      attendee.isInternational ? "Yes" : "No",
      attendee.checkedInAt ? "Arrived" : "Expected",
      attendee.checkedInAt ?? "",
      attendee.sessionTitles.join("; "),
    ]),
  ];
  return "\ufeff" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

// Validate creation of a new session (id is ignored/auto-generated)
export function validateSessionCreate(input: unknown):
  | { value: Omit<SessionEdit, "id">; error?: never }
  | { error: string; value?: never } {
  // Reject non‑object, null, or array inputs early
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "A session definition is required." };
  }
  // Ensure an id field is present but will be ignored by the edit validator
  const body = { ...(input as Record<string, unknown>), id: "new-session" };
  const result = validateSessionEdit(body);
  if (result.error !== undefined) {
    return { error: result.error };
  }
  const { title, start, end, venueId } = result.value;
  return { value: { title, start, end, venueId } };
}

// Generate CSV for a list of sessions
export function programmeCsv(sessions: OrganizerSession[]) {
  const header = ["Session", "Start", "End", "Room", "Agenda picks", "Session check-ins"];
  const sorted = [...sessions].sort((a, b) => {
    let cmp = a.start.localeCompare(b.start);
    if (cmp !== 0) return cmp;
    cmp = a.title.localeCompare(b.title);
    if (cmp !== 0) return cmp;
    return a.id.localeCompare(b.id);
  });
  const rows = [header, ...sorted.map((s) => [
    s.title,
    s.start,
    s.end,
    s.venueName,
    String(s.picks),
    String(s.checkIns),
  ])];
  return "\ufeff" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

/**
 * Generate CSV for planning tasks.
 * Columns: Task, Owner, Phase, Status, Due date, Overdue
 */
export function planningCsv(tasks: OrganizerTask[], today: string) {
  const header = ["Task", "Owner", "Phase", "Status", "Due date", "Overdue"];
  const phaseLabels: Record<TaskPhase, string> = {
    before: "Before the event",
    during: "Event day",
    after: "After the event",
  };
  const statusLabels: Record<TaskStatus, string> = {
    todo: "To do",
    doing: "In progress",
    done: "Done",
  };
  const rows = [header, ...tasks.map((t) => {
    const overdue = t.status !== "done" && t.dueDate !== null && t.dueDate < today ? "Yes" : "No";
    return [
      t.title,
      t.owner,
      phaseLabels[t.phase],
      statusLabels[t.status],
      t.dueDate ?? "",
      overdue,
    ];
  })];
  return "\ufeff" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

// Generate CSV for feedback responses
export function feedbackCsv(responses: FeedbackResponse[], sessions: FeedbackSession[]) {
  const header = ["Session", "Rating (out of 3)", "Sentiment", "Comment", "Submitted at (UTC)"];
  const sessionMap = new Map<string, string>(sessions.map((s) => [s.id, s.title] as [string, string]));
  const sentimentLabels: Record<number, string> = {
    1: "Needs attention",
    2: "Neutral",
    3: "Positive",
  };
  const rows = [header, ...responses.map((r) => {
    const sessionTitle = sessionMap.get(r.sessionId) ?? "Unknown session";
    const rating = r.rating !== undefined && r.rating !== null ? String(r.rating) : "";
    const sentiment = sentimentLabels[r.rating] ?? "";
    const comment = r.comment ?? "";
    const submitted = r.createdAt ?? "";
    return [sessionTitle, rating, sentiment, comment, submitted];
  })];
  return "\ufeff" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
