import { describe, it, expect } from 'vitest';
import { flattenTasks } from '../taskProjection';
import type { TaskLike } from '../../types/task';

function t(id: string, parentTaskId: string | null, orderValue: number, isCompleted = false): TaskLike {
  return { id, parentTaskId, orderValue, createdAt: '2026-01-01', isCompleted };
}

const shape = (rows: ReturnType<typeof flattenTasks>) =>
  rows.map((r) => `${'  '.repeat(r.depth)}${r.id}`);

describe('flattenTasks completedLast', () => {
  it('puts completed siblings after open ones, keeping stored order inside each group', () => {
    const tasks = [t('a', null, 0, true), t('b', null, 1000), t('c', null, 2000, true), t('d', null, 3000)];
    expect(shape(flattenTasks(tasks, { completedLast: true }))).toEqual(['b', 'd', 'a', 'c']);
  });

  it('orders each nesting level on its own', () => {
    const tasks = [
      t('p', null, 0),
      t('p1', 'p', 0, true),
      t('p2', 'p', 1000),
      t('q', null, 1000),
    ];
    expect(shape(flattenTasks(tasks, { completedLast: true }))).toEqual(['p', '  p2', '  p1', 'q']);
  });

  it('moves a completed parent down with its whole block, open children included', () => {
    const tasks = [t('p', null, 0, true), t('p1', 'p', 0), t('q', null, 1000)];
    expect(shape(flattenTasks(tasks, { completedLast: true }))).toEqual(['q', 'p', '  p1']);
  });

  it('keeps the stored order when the option is off or omitted', () => {
    const tasks = [t('a', null, 0, true), t('b', null, 1000)];
    expect(shape(flattenTasks(tasks))).toEqual(['a', 'b']);
    expect(shape(flattenTasks(tasks, { completedLast: false }))).toEqual(['a', 'b']);
  });

  it('restores the original position once a task is reopened', () => {
    const open = [t('a', null, 0), t('b', null, 1000), t('c', null, 2000)];
    const done = [t('a', null, 0, true), ...open.slice(1)];
    expect(shape(flattenTasks(done, { completedLast: true }))).toEqual(['b', 'c', 'a']);
    expect(shape(flattenTasks(open, { completedLast: true }))).toEqual(['a', 'b', 'c']);
  });
});
