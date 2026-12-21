import type { TaskOrderScope } from '../types/drag';
import type { TaskIndentMove } from '../types/taskIndent';
import { flattenTasks, getSubtreeBlock, MAX_DEPTH } from './taskProjection';
import type { Task } from '../types/task';

export function shareTaskNestingScope(a: Task, b: Task, datedList: boolean): boolean {
  return a.collectionId === b.collectionId &&
    (a.sectionId ?? null) === (b.sectionId ?? null) &&
    (!datedList || (a.dueDate?.slice(0, 10) ?? null) === (b.dueDate?.slice(0, 10) ?? null));
}

export function resolveTaskIndent(
  visibleTasks: Task[], id: string, direction: 1 | -1, scope: TaskOrderScope, completedLast = false,
): TaskIndentMove | null {
  const task = visibleTasks.find((item) => item.id === id);
  if (!task) return null;
  const sameList = visibleTasks.filter((item) => shareTaskNestingScope(item, task, scope.kind === 'day'));
  const rows = flattenTasks(sameList);
  // Tab nests under the sibling shown above, which completed-last moves; positions stay in stored order.
  const shownRows = completedLast ? flattenTasks(sameList, { completedLast }) : rows;
  const index = rows.findIndex((row) => row.id === id);
  if (index < 0) return null;
  const current = rows[index]!;
  const block = getSubtreeBlock(rows, id);
  let parentId: string | null;
  let position: number;

  if (direction === 1) {
    const shownIndex = shownRows.findIndex((row) => row.id === id);
    const previous = shownRows.slice(0, shownIndex).reverse().find((row) =>
      row.depth === current.depth && row.parentId === current.parentId,
    );
    if (!previous) return null;
    parentId = previous.id;
    position = rows.filter((row) => row.parentId === parentId).length;
  } else {
    if (!current.parentId) return null;
    const parent = rows.find((row) => row.id === current.parentId);
    if (!parent) return null;
    parentId = parent.parentId;
    position = rows.filter((row) => row.parentId === parentId).findIndex((row) => row.id === parent.id) + 1;
  }

  if (Math.max(...block.map((row) => row.depth + direction)) > MAX_DEPTH) return null;
  const siblings = rows.filter((row) => row.parentId === parentId && !block.some((member) => member.id === row.id));
  const previousOrder = siblings[position - 1]?.task.orderValue;
  const nextOrder = siblings[position]?.task.orderValue;
  const orderValue = previousOrder !== undefined && nextOrder !== undefined
    ? Math.floor((previousOrder + nextOrder) / 2)
    : previousOrder !== undefined ? previousOrder + 1000 : nextOrder !== undefined ? nextOrder - 1000 : 0;
  const blockIds = new Set(block.map((row) => row.id));
  const nextTasks = visibleTasks.map((item) => {
    if (!blockIds.has(item.id)) return item;
    return {
      ...item,
      indent: (rows.find((row) => row.id === item.id)?.depth ?? item.indent ?? 0) + direction,
      ...(item.id === id ? { parentTaskId: parentId ?? undefined, orderValue } : {}),
    };
  });
  return {
    input: {
      parentTaskId: parentId, scope, position,
      ...(scope.kind === 'status' ? { statusId: scope.statusId } : {}),
      ...(scope.kind === 'priority' ? { priority: scope.priority } : {}),
    },
    tasks: nextTasks,
  };
}
