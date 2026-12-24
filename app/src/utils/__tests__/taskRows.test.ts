import { describe, expect, it } from 'vitest';
import type { Task } from '../../types/task';
import { settleEditedRow, settleRow } from '../taskRows';

const row = (id: string): Task => ({ id, title: id, priority: 4, isCompleted: false, orderValue: 0, type: 'task' });
const ids = (rows: Task[]) => rows.map(({ id }) => id);

describe('settleRow', () => {
  it('puts the saved task in the place of its unsaved row', () => {
    expect(ids(settleRow([row('a'), row('temp-1'), row('b')], 'temp-1', row('saved')))).toEqual(['a', 'saved', 'b']);
  });

  it('takes the row out when there is no task to show in this list', () => {
    expect(ids(settleRow([row('a'), row('temp-1')], 'temp-1'))).toEqual(['a']);
  });

  it('shows the saved task once when a refetch brought it in first', () => {
    expect(ids(settleRow([row('temp-1'), row('a'), row('saved')], 'temp-1', row('saved')))).toEqual(['saved', 'a']);
  });

  it('keeps the list when a refetch already replaced the unsaved row', () => {
    expect(ids(settleRow([row('a'), row('saved')], 'temp-1', row('saved')))).toEqual(['a', 'saved']);
  });
});

describe('settleEditedRow', () => {
  it('leaves the day of a subtask alone when the task stays on its own, however the API writes it', () => {
    const before = { ...row('plan'), dueDate: '2026-12-24' };
    const step = { ...row('step'), parentTaskId: 'plan', dueDate: '2026-12-26' };
    const saved = { ...before, title: 'new plan', dueDate: '2026-12-24T00:00:00.000Z' };
    expect(settleEditedRow([before, step], before, saved)).toEqual([saved, step]);
  });
});
