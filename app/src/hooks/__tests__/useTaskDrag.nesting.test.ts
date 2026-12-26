import { describe, it, expect } from 'vitest';
import { resolveMove } from '../useTaskDrag';
import { flattenTasks } from '../../utils/taskProjection';
import type { TaskDragData } from '../../types/drag';
import type { Task } from '../../types/task';

/**
 * A drag that crosses dates travels a long way vertically, and the pointer
 * drifts sideways on the way. That drift used to be read as nesting intent -
 * ~90px of it requested four levels - so a task dropped on another day landed
 * as a child of whatever row happened to sit above it, at whatever depth that
 * row permitted. A top-level parent became a child of a completed subtask.
 *
 * Landing on a new date is a coarse gesture. It puts the task on that date at
 * top level; indenting is a separate, deliberate act afterwards.
 */

const task = (partial: Partial<Task> & { id: string }): Task =>
  ({
    title: partial.id,
    priority: 4,
    isCompleted: false,
    orderValue: 0,
    type: 'task',
    ...partial,
  }) as Task;

// Ordered as Daily renders: newest date first.
const tasks: Task[] = [
  task({ id: 'faxina', dueDate: '2026-07-19', orderValue: 1000 }),
  task({ id: 'talheres', dueDate: '2026-07-19', orderValue: 1100, parentTaskId: 'faxina' }),
  task({ id: 'cuidar', dueDate: '2026-07-19', orderValue: 1500 }),
  task({ id: 'comprar', dueDate: '2026-07-18', orderValue: 2000 }),
  task({ id: 'quetiapina', dueDate: '2026-07-18', orderValue: 2100, parentTaskId: 'comprar' }),
  task({ id: 'duloxetina', dueDate: '2026-07-18', orderValue: 2200, parentTaskId: 'comprar' }),
];

const rows = flattenTasks(tasks);

const dragData = (id: string, dueDate: string, subtreeIds: string[]): TaskDragData => ({
  kind: 'task',
  taskId: id,
  parentTaskId: null,
  collectionId: 'c1',
  dueDate,
  depth: 0,
  containerId: `day:${dueDate}`,
  subtreeIds,
  sectionId: null,
});

const scope = { kind: 'day', dueDate: '2026-07-19' } as const;
const active = dragData('cuidar', '2026-07-19', ['cuidar']);

describe('useTaskDrag: a drop onto another date lands top-level', () => {
  // Each of these produced a nested result before: sideways drift during the
  // drag was granted as nesting by whichever row sat above the drop.
  for (const [label, target, offsetX] of [
    ['drift onto a nested row', 'quetiapina', 240],
    ['drift onto the last child', 'duloxetina', 240],
    ['drift onto a top-level row', 'comprar', 240],
    ['mild drift', 'quetiapina', 60],
    ['no drift at all', 'quetiapina', 0],
  ] as const) {
    it(`${label}`, () => {
      const move = resolveMove({
        rows,
        active,
        over: dragData(target, '2026-07-18', [target]),
        offsetX,
        scope,
      });

      expect(move).not.toBeNull();
      expect(move!.parentTaskId).toBeNull();
      expect(move!.depth).toBe(0);
    });
  }

  it('still moves the task to the new date', () => {
    const move = resolveMove({
      rows,
      active,
      over: dragData('quetiapina', '2026-07-18', ['quetiapina']),
      offsetX: 240,
      scope,
    });

    expect(move!.input.dueDate).toBe('2026-07-18');
    expect(move!.input.parentTaskId).toBeNull();
  });

  it('counts the position among top-level siblings, not among the children the drift implied', () => {
    // "duloxetina" is the second child of "comprar". The drift alone would nest
    // the task under "quetiapina" at index 0; at top level it goes after "comprar".
    const move = resolveMove({
      rows,
      active,
      over: dragData('duloxetina', '2026-07-18', ['duloxetina']),
      offsetX: 240,
      scope,
    });

    expect(move!.input).toMatchObject({ parentTaskId: null, position: 1 });
  });

  it('leaves same-day nesting alone, where the gesture is deliberate', () => {
    // Dropping below "faxina" on its own date may still nest under it: no date
    // boundary was crossed, so horizontal intent is the user's actual intent.
    const move = resolveMove({
      rows,
      active,
      over: dragData('talheres', '2026-07-19', ['talheres']),
      offsetX: 60,
      scope,
    });

    expect(move!.parentTaskId).toBe('faxina');
    expect(move!.depth).toBe(1);
  });
});

describe('rightward task drops', () => {
  const list = flattenTasks([
    task({ id: 'parent', collectionId: 'c1', sectionId: 's1', dueDate: '2026-07-19', orderValue: 0 }),
    task({ id: 'child', collectionId: 'c1', sectionId: 's1', dueDate: '2026-07-19', orderValue: 1000 }),
  ]);
  const data = (id: string): TaskDragData => ({
    ...dragData(id, '2026-07-19', [id]), collectionId: 'c1', sectionId: 's1', containerId: 'section:s1',
  });

  it('nests as first child when released over the parent row', () => {
    const move = resolveMove({ rows: list, active: data('child'), over: data('parent'), offsetX: 24, scope: { kind: 'section', sectionId: 's1' } });
    expect(move?.input).toMatchObject({ parentTaskId: 'parent', position: 0 });
    expect(move?.depth).toBe(1);
  });

  it('nests using the current position when released over its own row', () => {
    const move = resolveMove({ rows: list, active: data('child'), over: data('child'), offsetX: 24, scope: { kind: 'section', sectionId: 's1' } });
    expect(move?.input).toMatchObject({ parentTaskId: 'parent', position: 0 });
  });

  it('rejects a drop whose descendants would exceed depth five', () => {
    const branch = [task({ id: 'branch', dueDate: '2026-07-19', collectionId: 'c1', sectionId: 's1', orderValue: 0 })];
    let parentId = 'branch';
    for (let depth = 1; depth <= 5; depth++) {
      const id = `branch-${depth}`;
      branch.push(task({ id, parentTaskId: parentId, dueDate: '2026-07-19', collectionId: 'c1', sectionId: 's1' }));
      parentId = id;
    }
    const other = [task({ id: 'other', dueDate: '2026-07-19', collectionId: 'c1', sectionId: 's1', orderValue: 1000 })];
    parentId = 'other';
    for (let depth = 1; depth <= 5; depth++) {
      const id = `other-${depth}`;
      other.push(task({ id, parentTaskId: parentId, dueDate: '2026-07-19', collectionId: 'c1', sectionId: 's1' }));
      parentId = id;
    }
    const active = { ...data('branch'), subtreeIds: branch.map((item) => item.id) };
    expect(resolveMove({ rows: flattenTasks([...branch, ...other]), active, over: data('other-5'), offsetX: 24, scope: { kind: 'section', sectionId: 's1' } })).toBeNull();
  });
});
