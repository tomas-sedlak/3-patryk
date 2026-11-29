"use client";

import { useState, type FormEvent } from "react";
import { orderTasks } from "@/lib/task-order";
import {
  taskPhases, taskStatuses, summarizeReadiness, isTaskOverdue,
  type TaskInput, type OrganizerTask, type TaskPhase, type TaskStatus,
  type PlanningFilters, filterPlanningTasks,
} from "@/lib/tasks";
import { planningCsv } from "@/lib/organizer";

const phaseNames: Record<TaskPhase, string> = { before: "Before the event", during: "Event day", after: "After the event" };
const statusNames: Record<TaskStatus, string> = { todo: "To do", doing: "In progress", done: "Done" };
const emptyTask: TaskInput = { title: "", owner: "", phase: "before", status: "todo", dueDate: null };
const taskKey = (task: OrganizerTask) => JSON.stringify([task.id, task.title, task.owner, task.phase, task.status, task.dueDate]);
const errorMessage = (cause: unknown) => cause instanceof Error ? cause.message : "Connection lost. Please try again.";

async function requestTasks(method: "GET" | "POST" | "PATCH", body?: unknown) {
  const response = await fetch("/api/organizer/tasks", {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Could not update the planning board.");
  return data as { task?: OrganizerTask; tasks?: OrganizerTask[] };
}

function TaskFields({ value, onChange, includeStatus = false }: {
  value: TaskInput;
  onChange: (value: TaskInput) => void;
  includeStatus?: boolean;
}) {
  return (
    <div className="space-y-3">
      <label className="block space-y-1 text-sm">
        <span>Task title</span>
        <input className="input" value={value.title} required maxLength={200}
          onChange={(event) => onChange({ ...value, title: event.target.value })} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block min-w-0 space-y-1 text-sm">
          <span>Owner (optional)</span>
          <input className="input" value={value.owner} maxLength={80} placeholder="Team member or role"
            onChange={(event) => onChange({ ...value, owner: event.target.value })} />
        </label>
        <label className="block min-w-0 space-y-1 text-sm">
          <span>Due date (optional)</span>
          <input className="input min-w-0" type="date" min="1900-01-01" max="9999-12-31" value={value.dueDate ?? ""}
            onInput={(event) => onChange({ ...value, dueDate: event.currentTarget.value || null })}
            onChange={(event) => onChange({ ...value, dueDate: event.target.value || null })} />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Event phase</span>
          <select className="input" value={value.phase}
            onChange={(event) => onChange({ ...value, phase: event.target.value as TaskPhase })}>
            {taskPhases.map((phase) => <option key={phase} value={phase}>{phaseNames[phase]}</option>)}
          </select>
        </label>
        {includeStatus && <label className="block space-y-1 text-sm">
          <span>Task status</span>
          <select className="input" value={value.status}
            onChange={(event) => onChange({ ...value, status: event.target.value as TaskStatus })}>
            {taskStatuses.map((status) => <option key={status} value={status}>{statusNames[status]}</option>)}
          </select>
        </label>}
      </div>
    </div>
  );
}

function TaskEditor({ task, today, onSaved }: {
  task: OrganizerTask;
  today: string;
  onSaved: (task: OrganizerTask) => void;
}) {
  const [draft, setDraft] = useState<TaskInput>({ title: task.title, owner: task.owner,
    phase: task.phase, status: task.status, dueDate: task.dueDate });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const changed = draft.title !== task.title || draft.owner !== task.owner || draft.phase !== task.phase ||
    draft.status !== task.status || draft.dueDate !== task.dueDate;
  const overdue = isTaskOverdue(task, today);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !changed) return;
    setSaving(true);
    setError("");
    try {
      const data = await requestTasks("PATCH", { ...draft, id: task.id });
      if (!data.task) throw new Error("The server did not return the saved task.");
      onSaved(data.task);
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setSaving(false); }
  }

  return (
    <li className="rounded-xl border border-[var(--line)] p-3">
      <details>
        <summary className="cursor-pointer space-y-2 text-sm">
          <span className="break-words font-semibold">{task.title}</span>
          <span className="flex flex-wrap items-center gap-2">
            <span className={`chip ${task.status === "done" ? "active" : ""}`}>{statusNames[task.status]}</span>
            <span className="text-[var(--muted)]">{phaseNames[task.phase]}</span>
            {overdue && <span className="font-semibold text-[var(--warn)]">Overdue</span>}
          </span>
          <span className="block text-[var(--muted)]">
            {task.owner || "Unassigned"}{task.dueDate ? ` · Due ${task.dueDate}` : " · No deadline"}
          </span>
          <span className="block text-[var(--accent-2)]">Edit task</span>
        </summary>
        <form onSubmit={save} className="mt-4 space-y-3">
          <fieldset disabled={saving} className="min-w-0 space-y-3">
            <TaskFields value={draft} onChange={setDraft} includeStatus />
            <button type="submit" disabled={saving || !changed}
              className="btn btn-teal text-sm disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? "Saving…" : "Save task"}
            </button>
          </fieldset>
          {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
        </form>
      </details>
    </li>
  );
}

export function TaskBoard({ initialTasks, today }: { initialTasks: OrganizerTask[]; today: string }) {
  const [tasks, setTasks] = useState(initialTasks);
  const [draft, setDraft] = useState<TaskInput>({ ...emptyTask });
  const [phase, setPhase] = useState<TaskPhase | "all">("all");
  const [status, setStatus] = useState<PlanningFilters["status"]>("all");
  const [query, setQuery] = useState("");
  const [owner, setOwner] = useState("all");
  const [deadline, setDeadline] = useState<PlanningFilters["deadline"]>("all");
  const [busy, setBusy] = useState<"create" | "template" | "refresh" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const summary = summarizeReadiness(tasks);
  const overdue = tasks.filter((task) => isTaskOverdue(task, today)).length;
  const ownerOptions = Array.from(new Set([
    ...tasks.map((t) => t.owner).filter((o) => o),
    ...(owner.startsWith("owner:") ? [owner.slice(6)] : [])
  ])).sort();
  const visible = filterPlanningTasks(orderTasks(tasks), {
    query,
    owner: owner === "all" ? null : owner === "unassigned" ? "" : owner.slice(6),
    deadline,
    phase,
    status,
}, today);

  async function update(action: "create" | "template" | "refresh", event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (busy) return;
    setBusy(action);
    setError("");
    setNotice("");
    try {
      const data = await requestTasks(action === "refresh" ? "GET" : "POST",
        action === "refresh" ? undefined : action === "template" ? { template: true } : draft);
      if (action === "create") {
        if (!data.task) throw new Error("The server did not return the new task.");
        const task = data.task;
        setTasks((previous) => [...previous, task]);
        setDraft({ ...emptyTask });
        setNotice(`Added ${task.title}.`);
      } else {
        if (!Array.isArray(data.tasks)) throw new Error("The server did not return the task list.");
        setTasks(data.tasks);
        setNotice(action === "template" ? "Starter checklist is ready. Assign owners and adjust deadlines for your team." : "Tasks refreshed.");
      }
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(null); }
  }

  function saved(task: OrganizerTask) {
    setTasks((previous) => previous.map((item) => item.id === task.id ? task : item));
    setNotice(`Saved ${task.title}.`);
  }

  return (
    <section className="panel space-y-4 p-4" aria-labelledby="planning-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="planning-heading" className="text-xl font-semibold">Event planning board</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">One checklist for preparation, event day, and follow-up.</p>
        </div>
        <button type="button" className="btn btn-ghost text-sm disabled:opacity-50" disabled={busy !== null}
          onClick={() => update("refresh")}>{busy === "refresh" ? "Refreshing…" : "Refresh tasks"}</button>
      </div>
      <div className="space-y-2">
        <p className="text-sm"><strong>{summary.done} of {summary.total} complete</strong> · {summary.percentDone}% complete
          {overdue > 0 && <span className="text-[var(--warn)]"> · {overdue} overdue</span>}</p>
        <progress className="h-3 w-full accent-[var(--accent)]" max={100} value={summary.percentDone}
          aria-label="Checklist completion" />
        <div className="grid gap-2 sm:grid-cols-3">
          {taskPhases.map((item) => <p key={item} className="rounded-xl border border-[var(--line)] p-3 text-sm">
            {phaseNames[item]} <span className="text-[var(--muted)]">{summary.phases[item].done}/{summary.phases[item].total}</span>
          </p>)}
        </div>
      </div>
      {notice && <p role="status" className="text-sm text-[var(--accent-2)]">{notice}</p>}
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
      {tasks.length === 0 && <div className="space-y-3 rounded-xl border border-[var(--line)] p-3">
        <p className="text-sm text-[var(--muted)]">Start with nine reusable tasks covering preparation, event-day operations, and follow-up, or add your own.</p>
        <button type="button" className="btn btn-primary text-sm disabled:opacity-50" disabled={busy !== null}
          onClick={() => update("template")}>{busy === "template" ? "Preparing…" : "Use starter checklist"}</button>
      </div>}
      <details className="rounded-xl border border-[var(--line)] p-3">
        <summary className="cursor-pointer text-sm font-semibold">Add a task</summary>
        <form onSubmit={(event) => update("create", event)} className="mt-4 space-y-3">
          <p className="text-sm text-[var(--muted)]">Owners are team names or roles. Assigning a task does not send a notification.</p>
          <fieldset disabled={busy !== null} className="min-w-0 space-y-3">
            <TaskFields value={draft} onChange={setDraft} />
            <button type="submit" className="btn btn-teal text-sm disabled:opacity-50" disabled={busy !== null}>
              {busy === "create" ? "Adding…" : "Add task"}
            </button>
          </fieldset>
        </form>
      </details>
{tasks.length > 0 && <>
            <div className="grid gap-3 sm:grid-cols-2">
              {/* Phase filter */}
              <label className="block space-y-1 text-sm"><span>Filter by phase</span>
                <select className="input" value={phase} onChange={(e) => setPhase(e.target.value as TaskPhase | "all")}>
                  <option value="all">All phases</option>
                  {taskPhases.map((item) => <option key={item} value={item}>{phaseNames[item]}</option>)}
                </select>
              </label>
              {/* Status filter */}
              <label className="block space-y-1 text-sm"><span>Filter by progress</span>
                <select className="input" value={status} onChange={(e) => setStatus(e.target.value as PlanningFilters["status"]) }>
                  <option value="all">All tasks</option>
                  <option value="open">Open tasks</option>
                  <option value="done">Completed tasks</option>
                </select>
              </label>
              {/* Owner filter */}
              <label className="block space-y-1 text-sm"><span>Task owner</span>
                <select className="input" value={owner} onChange={(e) => setOwner(e.target.value)}>
                  <option value="all">All owners</option>
                  <option value="unassigned">Unassigned</option>
                  {ownerOptions.map((name) => (
                    <option key={name} value={`owner:${name}`}>Owner: {name}</option>
                  ))}
                </select>
              </label>
              {/* Deadline filter */}
              <label className="block space-y-1 text-sm"><span>Deadline filter</span>
                <select className="input" value={deadline} onChange={(e) => setDeadline(e.target.value as PlanningFilters["deadline"]) }>
                  <option value="all">All deadlines</option>
                  <option value="overdue">Overdue</option>
                  <option value="undated">No deadline</option>
                </select>
              </label>
            </div>
            {/* Search and actions */}
            <div className="space-y-2 mt-2">
              <label className="block text-sm"><span>Search tasks</span>
                <input type="search" className="input w-full" placeholder="Title or owner" value={query}
                  onChange={(e) => setQuery(e.target.value)} />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-ghost text-sm" onClick={() => {
                  setQuery("");
                  setOwner("all");
                  setDeadline("all");
                  setPhase("all");
                  setStatus("all");
                }}>Clear filters</button>
                <button type="button" className="btn btn-ghost text-sm"
                  disabled={visible.length === 0}
                  onClick={() => {
                    const csv = planningCsv(visible, today);
                    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `${today}-checklist.csv`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}>Export filtered checklist</button>
              </div>
            </div>
          <p role="status" className="text-sm text-[var(--muted)]">Showing {visible.length} of {tasks.length} tasks · Deadlines use the event’s local date.</p>
          {visible.length === 0 && <p className="text-sm text-[var(--muted)]">No tasks match these filters.</p>}
          <ul className="space-y-3">{visible.map((task) => <TaskEditor key={taskKey(task)} task={task} today={today} onSaved={saved} />)}</ul>
        </>}
    </section>
  );
}
