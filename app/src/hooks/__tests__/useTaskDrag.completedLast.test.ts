import { describe, it, expect } from 'vitest';
import { resolveMove } from '../useTaskDrag';
import { flattenTasks } from '../../utils/taskProjection';
import type { TaskDragData } from '../../types/drag';
import type { Task } from '../../types/task';

/**
 * With completed tasks shown last, the rows a user drags over are in display
 * order, while the server positions a move by stored order. The move has to name
 * its neighbour (`afterTaskId`) in stored order, or the drop lands somewhere else.
 */

const task = (id: string, orderValue: number, isCompleted = false): Task =>
  ({ id, title: id, priority: 4, isCompleted, orderValue, type: 'task', collectionId: 'c1' }) as Task;

// Stored: O1 C1 O2 C2 O3. Displayed: O1 O2 O3 C1 C2.
const tasks = [task('O1', 1000), task('C1', 2000, true), task('O2', 3000), task('C2', 4000, true), task('O3', 5000)];
const scope = { kind: 'collection', collectionId: 'c1' } as const;

const drag = (id: string): TaskDragData => ({
  kind: 'task', taskId: id, parentTaskId: null, collectionId: 'c1', sectionId: null,
  dueDate: null, depth: 0, containerId: 'collection:c1', subtreeIds: [id],
});

const moveOver = (activeId: string, overId: string, completedLast = true) =>
  resolveMove({
    rows: flattenTasks(tasks, { completedLast }),
    active: drag(activeId),
    over: drag(overId),
    offsetX: 0,
    scope,
    completedLast,
  })!;

describe('resolveMove with completed tasks last', () => {
  it('drops at the top of the open tasks', () => {
    const move = moveOver('O3', 'O1');
    expect(move.input).toMatchObject({ afterTaskId: null, position: 0 });
    expect(move.orderValue).toBe(0);
  });

  it('names the stored neighbour when dropping below an open task', () => {
    const move = moveOver('O1', 'O3');
    expect(move.input).toMatchObject({ afterTaskId: 'O2', position: 2 });
    expect(move.orderValue).toBe(3500);
  });

  it('ends an open task at the end of the open tasks when dropped in the completed zone', () => {
    const move = moveOver('O1', 'C2');
    expect(move.input).toMatchObject({ afterTaskId: 'O3', position: 4 });
  });

  it('starts the completed zone when a completed task is dropped among the open ones', () => {
    const move = moveOver('C2', 'O2');
    expect(move.input).toMatchObject({ afterTaskId: 'O1', position: 1 });
  });

  it('keeps naming the displayed neighbour when the option is off', () => {
    const move = moveOver('O3', 'O2', false);
    expect(move.input.afterTaskId).toBe('C1');
  });
});
