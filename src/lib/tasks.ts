// PERUN drafted the validator and progress calculations; reviewed for date and enum edge cases.
export const taskPhases = ["before", "during", "after"] as const;
export const taskStatuses = ["todo", "doing", "done"] as const;
export type TaskPhase = typeof taskPhases[number];
export type TaskStatus = typeof taskStatuses[number];
export type TaskInput = {
  title: string;
  owner: string;
  phase: TaskPhase;
  status: TaskStatus;
  dueDate: string | null;
};
export type OrganizerTask = TaskInput & { id: string };

export function validateTaskInput(input: unknown):
  | { value: TaskInput; error?: never }
  | { error: string; value?: never } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "A task is required." };
  }
  const raw = input as Record<string, unknown>;
  if (typeof raw.title !== "string" || !raw.title.trim() || raw.title.trim().length > 200) {
    return { error: "Use a task title between 1 and 200 characters." };
  }
  const owner = raw.owner === undefined ? "" : raw.owner;
  if (typeof owner !== "string" || owner.trim().length > 80) {
    return { error: "Use an owner name of at most 80 characters." };
  }
  const phase = raw.phase === undefined ? "before" : raw.phase;
  const status = raw.status === undefined ? "todo" : raw.status;
  if (!taskPhases.includes(phase as TaskPhase)) return { error: "Choose before, during, or after the event." };
  if (!taskStatuses.includes(status as TaskStatus)) return { error: "Choose to do, in progress, or done." };
  const dueDate = raw.dueDate === undefined || raw.dueDate === "" ? null : raw.dueDate;
  if (dueDate !== null) {
    if (typeof dueDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      return { error: "Use a deadline in YYYY-MM-DD format." };
    }
    const [year, month, day] = dueDate.split("-").map(Number);
    const date = new Date(`${dueDate}T00:00:00Z`);
    if (year < 1900 || date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) {
      return { error: "Choose a valid calendar date from 1900 onwards." };
    }
  }
  return { value: { title: raw.title.trim(), owner: owner.trim(), phase: phase as TaskPhase, status: status as TaskStatus, dueDate } };
}

export function summarizeReadiness(tasks: Pick<OrganizerTask, "phase" | "status">[]) {
  const phases = { before: { total: 0, done: 0 }, during: { total: 0, done: 0 }, after: { total: 0, done: 0 } };
  let done = 0;
  for (const task of tasks) {
    phases[task.phase].total++;
    if (task.status === "done") {
      phases[task.phase].done++;
      done++;
    }
  }
  return { total: tasks.length, done, remaining: tasks.length - done,
    percentDone: tasks.length ? Math.round(done / tasks.length * 100) : 0, phases };
}

export function isTaskOverdue(task: Pick<OrganizerTask, "status" | "dueDate">, today: string) {
  return task.status !== "done" && task.dueDate !== null && task.dueDate < today;
}

export type PlanningFilters = {
  query: string;
  owner: string | null;
  deadline: "all" | "overdue" | "undated";
  phase: TaskPhase | "all";
  status: "all" | "open" | "done";
};

/**
 * Filter tasks for planning view.
 * Returns a new array preserving the original order.
 */
export function filterPlanningTasks(
  tasks: OrganizerTask[],
  filters: PlanningFilters,
  today: string,
): OrganizerTask[] {
  const query = filters.query.trim().toLowerCase();
  const hasQuery = query.length > 0;

  return tasks.filter((task) => {
    // Query match: title or owner contains substring (case‑insensitive)
    if (hasQuery) {
      const titleMatch = task.title.toLowerCase().includes(query);
      const ownerMatch = task.owner.toLowerCase().includes(query);
      if (!titleMatch && !ownerMatch) return false;
    }

    // Owner filter
    if (filters.owner !== null) {
      if (filters.owner === "") {
        if (task.owner !== "") return false; // unassigned only
      } else {
        if (task.owner !== filters.owner) return false;
      }
    }

    // Deadline filter
    if (filters.deadline === "overdue") {
      if (!isTaskOverdue(task, today)) return false;
    } else if (filters.deadline === "undated") {
      if (task.dueDate !== null) return false;
    }
    // else "all" – no restriction

    // Phase filter
    if (filters.phase !== "all" && task.phase !== filters.phase) return false;

    // Status filter
    if (filters.status === "open" && task.status === "done") return false;
    if (filters.status === "done" && task.status !== "done") return false;
    // "all" passes

    return true;
  });
}


export function starterTasks(eventDate: string): (TaskInput & { templateKey: string })[] {
  const deadline = (days: number) => {
    const date = new Date(`${eventDate}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };
  const templates: { key: string; title: string; phase: TaskPhase; days: number }[] = [
    { key: "rooms", title: "Confirm rooms and breakout schedule", phase: "before", days: -7 },
    { key: "speakers", title: "Collect speaker slides and test presentations", phase: "before", days: -1 },
    { key: "guests", title: "Send arrival information to international guests", phase: "before", days: -3 },
    { key: "checkin", title: "Brief the check-in team and test QR scanning", phase: "during", days: 0 },
    { key: "breakouts", title: "Check breakout rooms before sessions start", phase: "during", days: 0 },
    { key: "lunch", title: "Confirm catering and lunch signage", phase: "during", days: 0 },
    { key: "materials", title: "Share session materials and thank attendees", phase: "after", days: 1 },
    { key: "feedback", title: "Review feedback and capture improvements", phase: "after", days: 3 },
    { key: "debrief", title: "Hold a team debrief and prepare the next event", phase: "after", days: 7 },
  ];
  return templates.map((task) => ({ templateKey: task.key, title: task.title, owner: "", phase: task.phase,
    status: "todo", dueDate: deadline(task.days) }));
}
