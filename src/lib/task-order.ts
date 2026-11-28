import type { OrganizerTask } from "./tasks";

/**
 * Return a new array of tasks sorted with unfinished tasks first, then completed tasks.
 * Within each group the order is:
 *   1. deadline ascending (null deadlines are considered greater than any date)
 *   2. title ascending (simple string comparison)
 *   3. id ascending (simple string comparison)
 * The input array is never mutated.
 */
export function orderTasks(tasks: OrganizerTask[]): OrganizerTask[] {
  // Create a shallow copy to avoid mutating the original array.
  const copy = tasks.slice();
  const compare = (a: OrganizerTask, b: OrganizerTask): number => {
    // 1. unfinished vs finished (status === "done")
    const aDone = a.status === "done";
    const bDone = b.status === "done";
    if (aDone !== bDone) {
      return aDone ? 1 : -1; // unfinished (false) comes first
    }
    // 2. deadline ascending, null considered after any date
    if (a.dueDate !== b.dueDate) {
      if (a.dueDate === null) return 1;
      if (b.dueDate === null) return -1;
      if (a.dueDate < b.dueDate) return -1;
      if (a.dueDate > b.dueDate) return 1;
    }
    // 3. title ascending
    if (a.title !== b.title) {
      return a.title < b.title ? -1 : 1;
    }
    // 4. id ascending
    if (a.id !== b.id) {
      return a.id < b.id ? -1 : 1;
    }
    return 0;
  };
  copy.sort(compare);
  return copy;
}
