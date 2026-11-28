import test from "node:test";
import assert from "node:assert/strict";
import { validateTaskInput, summarizeReadiness, isTaskOverdue, starterTasks } from "../src/lib/tasks.ts";

test("task fields are trimmed and optional values default without accepting wrong types", () => {
  assert.deepEqual(validateTaskInput({ title: "  Confirm room  " }).value,
    { title: "Confirm room", owner: "", phase: "before", status: "todo", dueDate: null });
  assert.deepEqual(validateTaskInput({ title: "Task", owner: "  Team A ", phase: "after", status: "doing", dueDate: "" }).value,
    { title: "Task", owner: "Team A", phase: "after", status: "doing", dueDate: null });
  for (const input of [null, [], "task", {}, {title:" "}, {title:"x".repeat(201)},
    {title:"Task",owner:null}, {title:"Task",owner:1}, {title:"Task",owner:"x".repeat(81)},
    {title:"Task",phase:"__proto__"}, {title:"Task",phase:"constructor"}, {title:"Task",phase:null},
    {title:"Task",phase:[]}, {title:"Task",status:"complete"}, {title:"Task",status:false}]) {
    assert.ok(validateTaskInput(input).error, JSON.stringify(input));
  }
});

test("deadlines use real calendar dates, including leap-year and format boundaries", () => {
  for (const dueDate of [null, undefined, "", "1900-01-01", "2000-02-29", "2028-02-29", "9999-12-31"]) {
    assert.ok(validateTaskInput({ title: "Task", dueDate }).value, String(dueDate));
  }
  for (const dueDate of [false, 20270512, [], "2027-2-01", "2027-02-30", "2027-02-29", "1900-02-29",
    "2027-00-12", "2027-13-01", "2027-05-00", "2027-05-32", "2027-04-31", "1899-12-31", "2027-05-12T09:00:00Z"]) {
    assert.ok(validateTaskInput({ title: "Task", dueDate }).error, String(dueDate));
  }
});

test("readiness counts all phases and statuses without mutating tasks", () => {
  const tasks = [{ phase:"before", status:"done" }, {phase:"during",status:"doing"}, {phase:"after",status:"todo"}];
  const original = structuredClone(tasks);
  assert.deepEqual(summarizeReadiness(tasks), { total:3,done:1,remaining:2,percentDone:33,
    phases:{before:{total:1,done:1},during:{total:1,done:0},after:{total:1,done:0}} });
  assert.deepEqual(tasks, original);
  assert.equal(summarizeReadiness([]).percentDone, 0);
  assert.equal(summarizeReadiness([{phase:"after",status:"done"}]).percentDone,100);
});

test("overdue counts only unfinished tasks with a deadline before the event-local date", () => {
  assert.equal(isTaskOverdue({status:"todo",dueDate:"2027-05-11"},"2027-05-12"),true);
  assert.equal(isTaskOverdue({status:"doing",dueDate:"2027-05-11"},"2027-05-12"),true);
  for (const task of [{status:"done",dueDate:"2027-05-11"},{status:"todo",dueDate:"2027-05-12"},
    {status:"todo",dueDate:"2027-05-13"},{status:"todo",dueDate:null}]) {
    assert.equal(isTaskOverdue(task,"2027-05-12"),false);
  }
});

test("starter checklist covers every phase and dates move with the event across calendar boundaries", () => {
  const tasks = starterTasks("2028-03-01");
  assert.equal(tasks.length,9);
  assert.equal(new Set(tasks.map((task) => task.templateKey)).size,9);
  for (const task of tasks) assert.ok(validateTaskInput(task).value);
  assert.equal(tasks.find((task)=>task.templateKey==="speakers").dueDate,"2028-02-29");
  assert.equal(tasks.find((task)=>task.templateKey==="debrief").dueDate,"2028-03-08");
  for (const phase of ["before","during","after"]) assert.equal(tasks.filter((task)=>task.phase===phase).length,3);
  const moved = starterTasks("2029-01-01");
  assert.equal(moved.find((task)=>task.templateKey==="rooms").dueDate,"2028-12-25");
});
