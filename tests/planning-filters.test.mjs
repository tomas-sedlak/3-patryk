// Planning filters tests rewritten in plain JavaScript
import test from "node:test";
import assert from "node:assert/strict";
import { filterPlanningTasks } from "../src/lib/tasks.ts";
import { planningCsv } from "../src/lib/organizer.ts";

// Fixtures
const TODAY = "2027-05-12";
const tasks = [
  { id: "1", title: "Task One", owner: "Alice", phase: "before", status: "todo", dueDate: "2027-05-11" },
  { id: "2", title: "Task Two", owner: "Bob", phase: "during", status: "doing", dueDate: "2027-05-12" },
  { id: "3", title: "Task Three", owner: "", phase: "after", status: "done", dueDate: "2027-05-13" },
  { id: "4", title: "Unassigned task", owner: "", phase: "before", status: "todo", dueDate: null },
  { id: "5", title: "Alpha", owner: "alice", phase: "during", status: "todo", dueDate: "2027-05-11" },
  { id: "6", title: "Quote \"test\"", owner: "Comma,Owner", phase: "after", status: "todo", dueDate: "2027-05-11" },
  { id: "7", title: "=SUM(A1)", owner: "=A2", phase: "before", status: "todo", dueDate: "2027-05-11" },
];

function makeFilters(overrides = {}) {
  return {
    query: "",
    owner: null,
    deadline: "all",
    phase: "all",
    status: "all",
    ...overrides,
  };
}

// Basic filter tests (unchanged)
test("filterPlanningTasks – query (case‑insensitive) matches title or owner", () => {
  const filtered = filterPlanningTasks(tasks, makeFilters({ query: "alice" }), TODAY);
  const ids = filtered.map((t) => t.id);
  assert.deepStrictEqual(ids, ["1", "5"]);
});

test("filterPlanningTasks – exact owner filter (empty string = unassigned)", () => {
  const filtered = filterPlanningTasks(tasks, makeFilters({ owner: "" }), TODAY);
  const ids = filtered.map((t) => t.id);
  assert.deepStrictEqual(ids, ["3", "4"]);
});

test("filterPlanningTasks – exact owner filter (specific name)", () => {
  const filtered = filterPlanningTasks(tasks, makeFilters({ owner: "Alice" }), TODAY);
  const ids = filtered.map((t) => t.id);
  assert.deepStrictEqual(ids, ["1"]);
});

test("filterPlanningTasks – deadline overdue excludes today and done tasks", () => {
  const filtered = filterPlanningTasks(tasks, makeFilters({ deadline: "overdue" }), TODAY);
  const ids = filtered.map((t) => t.id);
  assert.deepStrictEqual(ids, ["1", "5", "6", "7"]);
});

test("filterPlanningTasks – deadline overdue does not include done‑past tasks", () => {
  const extra = [...tasks, { id: "8", title: "Done Past", owner: "X", phase: "before", status: "done", dueDate: "2027-05-10" }];
  const filtered = filterPlanningTasks(extra, makeFilters({ deadline: "overdue" }), TODAY);
  const ids = filtered.map((t) => t.id);
  assert.deepStrictEqual(ids, ["1", "5", "6", "7"]);
});

test("filterPlanningTasks – deadline undated", () => {
  const filtered = filterPlanningTasks(tasks, makeFilters({ deadline: "undated" }), TODAY);
  const ids = filtered.map((t) => t.id);
  assert.deepStrictEqual(ids, ["4"]);
});

test("filterPlanningTasks – phase filter", () => {
  const filtered = filterPlanningTasks(tasks, makeFilters({ phase: "before" }), TODAY);
  const ids = filtered.map((t) => t.id);
  assert.deepStrictEqual(ids, ["1", "4", "7"]);
});

test("filterPlanningTasks – status open vs done", () => {
  const open = filterPlanningTasks(tasks, makeFilters({ status: "open" }), TODAY).map((t) => t.id);
  const done = filterPlanningTasks(tasks, makeFilters({ status: "done" }), TODAY).map((t) => t.id);
  assert.deepStrictEqual(open, ["1", "2", "4", "5", "6", "7"]);
  assert.deepStrictEqual(done, ["3"]);
});

test("filterPlanningTasks – composition of multiple filters", () => {
  const filtered = filterPlanningTasks(
    tasks,
    makeFilters({ query: "task", phase: "before", status: "open" }),
    TODAY,
  ).map((t) => t.id);
  assert.deepStrictEqual(filtered, ["1", "4"]);
});

test("filterPlanningTasks – does not mutate original array (deep clone)", () => {
  const copy = structuredClone(tasks);
  filterPlanningTasks(tasks, makeFilters({ query: "alpha" }), TODAY);
  assert.deepStrictEqual(tasks, copy);
});

test("filterPlanningTasks – empty list returns empty array", () => {
  const filtered = filterPlanningTasks([], makeFilters(), TODAY);
  assert.deepStrictEqual(filtered, []);
});

test("filterPlanningTasks – no match returns empty array", () => {
  const filtered = filterPlanningTasks(tasks, makeFilters({ query: "nonexistent" }), TODAY);
  assert.deepStrictEqual(filtered, []);
});

test("filterPlanningTasks – whitespace‑trimmed query works", () => {
  const filtered = filterPlanningTasks(tasks, makeFilters({ query: "  alice  " }), TODAY);
  const ids = filtered.map((t) => t.id);
  assert.deepStrictEqual(ids, ["1", "5"]);
});

test("filterPlanningTasks literal reserved owner names", () => {
  const synthetic = [
    { id: "a", title: "One", owner: "all", phase: "before", status: "todo", dueDate: "2027-05-11" },
    { id: "b", title: "Two", owner: "unassigned", phase: "after", status: "todo", dueDate: "2027-05-13" },
  ];
  const filtered = filterPlanningTasks(synthetic, makeFilters({ owner: "all" }), TODAY);
  const ids = filtered.map((t) => t.id);
  assert.deepStrictEqual(ids, ["a"]);
});

test("filterPlanningTasks – all filters combined yields single match", () => {
  const filtered = filterPlanningTasks(tasks, makeFilters({ owner: "Alice", deadline: "overdue", phase: "before", status: "open", query: "Task" }), TODAY);
  const ids = filtered.map((t) => t.id);
  assert.deepStrictEqual(ids, ["1"]);
});

// planningCsv tests
test("planningCsv – header only when no tasks", () => {
  const csv = planningCsv([], TODAY);
  assert.strictEqual(csv, "\ufeff\"Task\",\"Owner\",\"Phase\",\"Status\",\"Due date\",\"Overdue\"");
});

test("planningCsv – includes complex quoting and formula prefix", () => {
  const csv = planningCsv(tasks, TODAY);
  assert.ok(csv.includes('\"Quote \"\"test\"\"\",\"Comma,Owner\",\"After the event\",\"To do\",\"2027-05-11\",\"Yes\"'));
  assert.ok(csv.includes('"\u0027=SUM(A1)"'));
  assert.ok(csv.includes('\"\u0027=A2\"'));
});

test("planningCsv – tasks order, special rows, and non‑mutation", () => {
  const copy = structuredClone(tasks);
  const csv = planningCsv(tasks, TODAY);
  // order: Task One before Task Two
  const idxOne = csv.indexOf('Task One');
  const idxTwo = csv.indexOf('Task Two');
  assert.ok(idxOne !== -1 && idxTwo !== -1 && idxOne < idxTwo, 'Task order incorrect');
  // today row for Bob should have No overdue flag
  assert.ok(csv.includes('"Task Two","Bob","Event day","In progress","2027-05-12","No"'), 'Bob today row missing or wrong');
  // blank owner and undated row from fixture4 (Unassigned task)
  assert.ok(csv.includes('"Unassigned task","","Before the event","To do","","No"'), 'Unassigned task row missing');
  // ensure original tasks not mutated
  assert.deepStrictEqual(tasks, copy, 'tasks mutated by planningCsv');
});

test("planningCsv – multiline title and owner are quoted literally", () => {
  const multiline = [{ id: "m", title: "Line1\nLine2", owner: "Owner\nName", phase: "before", status: "todo", dueDate: "2027-05-11" }];
  const csv = planningCsv(multiline, TODAY);
  assert.ok(csv.includes('"Line1\nLine2"'));
  assert.ok(csv.includes('"Owner\nName"'));
});
