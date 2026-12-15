import { flattenTasks, getSubtreeBlock } from './taskProjection';
import type { TaskMoveResponse } from '../types/api';
import type { TaskDragData } from '../types/drag';
import type { ResolvedMove, Task } from '../types/task';

/**
 * Normalise an API date to the bare `YYYY-MM-DD` the page models use.
 *
 * The API returns a full timestamp (`2026-07-18T00:00:00.000Z`). Daily buckets
 * rows by matching the date against `^\d{4}-\d{2}-\d{2}$` and falls back to
 * *today* when it does not match, so patching a raw timestamp straight into a
 * task silently collapses it - and every sibling returned alongside it - into
 * today's section.
 */
function toISODate(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  return value.slice(0, 10);
}

/**
 * Apply the projected move to local state so the list settles immediately.
 *
 * Only the fields the move actually changes are written - completion, priority
 * and content are left alone, which is what lets a completed task keep its exact
 * dropped position among open ones.
 */
export function applyMoveLocally(tasks: Task[], active: TaskDragData, move: ResolvedMove): Task[] {
  const rows = flattenTasks(tasks);
  const block = new Set(getSubtreeBlock(rows, active.taskId).map((r) => r.id));
  const rootDepthDelta = move.depth - (active.depth ?? 0);

  return tasks.map((task) => {
    if (task.id === active.taskId) {
      return {
        ...task,
        parentTaskId: move.parentTaskId ?? undefined,
        indent: move.depth,
        // Siblings sort by `orderValue` (`flattenTasks`, `buildSections`); left
        // at its pre-drag value, the row snaps straight back to its old slot
        // the instant this optimistic state re-sorts, before the request even
        // lands.
        orderValue: move.orderValue,
        ...(move.input.collectionId ? { collectionId: move.input.collectionId } : {}),
        ...(move.input.dueDate !== undefined ? { dueDate: move.input.dueDate ?? undefined } : {}),
        ...(move.input.sectionId !== undefined ? { sectionId: move.input.sectionId ?? undefined } : {}),
      };
    }
    if (block.has(task.id)) {
      // Descendants keep their parent links and relative depth.
      return {
        ...task,
        indent: Math.max(0, (task.indent ?? 0) + rootDepthDelta),
        ...(move.input.collectionId ? { collectionId: move.input.collectionId } : {}),
        ...(move.input.dueDate !== undefined ? { dueDate: move.input.dueDate ?? undefined } : {}),
        ...(move.input.sectionId !== undefined ? { sectionId: move.input.sectionId ?? undefined } : {}),
      };
    }
    return task;
  });
}

/**
 * Patch authoritative depth, parent, collection, date and order from the
 * server - the projection is a prediction, not the source of truth.
 */
export function applyServerMove(tasks: Task[], res: TaskMoveResponse): Task[] {
  const byId = new Map([...res.moved, ...res.reordered].map((t) => [t.id, t]));
  return tasks.map((t) => {
    const authoritative = byId.get(t.id);
    if (!authoritative) return t;

    const parentTaskId = authoritative.parentTaskId ?? undefined;
    const dueDate = toISODate(authoritative.dueDate);
    const indent = authoritative.depth ?? t.indent;

    // Same reference when nothing actually changed, so TaskItem's React.memo
    // can skip re-rendering this row - the trimmed payload is wasted if every
    // patched task still gets a fresh reference.
    if (
      parentTaskId === t.parentTaskId &&
      authoritative.collectionId === t.collectionId &&
      dueDate === t.dueDate &&
      authoritative.orderValue === t.orderValue &&
      indent === t.indent
    ) {
      return t;
    }

    return {
      ...t,
      parentTaskId,
      collectionId: authoritative.collectionId,
      dueDate,
      orderValue: authoritative.orderValue,
      indent,
    };
  });
}
