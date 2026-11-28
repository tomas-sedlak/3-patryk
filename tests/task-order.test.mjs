import test from 'node:test';
import assert from 'node:assert/strict';
import { orderTasks } from '../src/lib/task-order.ts';

/** Helper to create a task */
function mk({ id, title = 'A', status = 'todo', dueDate = null }) {
  return { id, title, owner: '', phase: 'before', status, dueDate };
}

test('unfinished tasks come before completed even if earlier deadline', () => {
  const tasks = [
    mk({ id: '1', status: 'done', dueDate: '2027-01-01' }),
    mk({ id: '2', status: 'todo', dueDate: '2027-12-31' }),
  ];
  const ordered = orderTasks(tasks);
  assert.equal(ordered[0].status, 'todo');
  assert.equal(ordered[1].status, 'done');
});

test('null deadlines are last within same group', () => {
  const tasks = [
    mk({ id: '1', dueDate: null }),
    mk({ id: '2', dueDate: '2023-01-01' }),
    mk({ id: '3', dueDate: '2022-12-31' }),
  ];
  const ordered = orderTasks(tasks);
  assert.equal(ordered[0].id, '3');
  assert.equal(ordered[1].id, '2');
  assert.equal(ordered[2].id, '1');
});

test('title and id tie-breaking', () => {
  const tasks = [
    mk({ id: 'b', title: 'Same' }),
    mk({ id: 'a', title: 'Same' }),
    mk({ id: 'c', title: 'Alpha' }),
  ];
  const ordered = orderTasks(tasks);
  assert.equal(ordered[0].title, 'Alpha'); // title sort first
  assert.equal(ordered[1].id, 'a'); // same title, id asc
  assert.equal(ordered[2].id, 'b');
});

test('empty input returns empty array', () => {
  const ordered = orderTasks([]);
  assert.deepEqual(ordered, []);
});

test('does not mutate original array', () => {
  const original = [mk({ id: 'b' }), mk({ id: 'a' })];
  const copy = structuredClone(original);
  const ordered = orderTasks(original);
  assert.notEqual(ordered, original);
  assert.deepEqual(ordered.map((task) => task.id), ['a', 'b']);
  assert.deepEqual(original, copy);
});
