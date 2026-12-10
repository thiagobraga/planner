import { flattenTasks, getSubtreeBlock, projectTaskDrop, projectionFitsSubtree } from './taskProjection';
import type { TaskOrderScope } from '../types/drag';
import type { CollectionDropData, DayDropData, NoDateDropData, SectionDropData, TaskDragData } from '../types/drag';
import type { FlatRow, ResolvedMove, Task } from '../types/task';

/**
 * Translate a drop target into the move the API should perform.
 *
 * Exported for tests: the preview strings are the only thing a screen-reader
 * user has to go on mid-drag, and jsdom gives dnd-kit zero-size rects, so a
 * driven keyboard drag never resolves a target there.
 */
export function resolveMove({
  rows,
  active,
  over,
  offsetX,
  scope,
}: {
  rows: FlatRow<Task>[];
  active: TaskDragData;
  over: TaskDragData | DayDropData | NoDateDropData | CollectionDropData | SectionDropData;
  offsetX: number;
  scope: TaskOrderScope;
}): ResolvedMove | null {
  // Dropped on the week-kanban's No-date column: clear the due date and file
  // back into the task's own collection ordering, same as the sidebar-collection
  // branch below but clearing the date instead of preserving it.
  if (over.kind === 'no-date') {
    return {
      input: {
        parentTaskId: null,
        dueDate: null,
        scope: { kind: 'collection', collectionId: active.collectionId },
        position: Number.MAX_SAFE_INTEGER,
      },
      parentTaskId: null,
      depth: 0,
      orderValue: Number.MAX_SAFE_INTEGER,
      announcement: 'Moved to No date.',
      preview: 'Drop to clear the due date.',
    };
  }

  // Dropped on a sidebar collection: file it there, promote to top level, and
  // keep the due date so a dated task stays on its day and merely gains a
  // collection. Omitting dueDate entirely is what preserves it server-side.
  if (over.kind === 'collection') {
    return {
      input: {
        parentTaskId: null,
        collectionId: over.collectionId,
        scope: { kind: 'collection', collectionId: over.collectionId },
        position: Number.MAX_SAFE_INTEGER, // append; the server clamps
      },
      parentTaskId: null,
      depth: 0,
      // This page's `rows` cannot see the target collection's real ordering,
      // so this is a rough "goes last" guess - overwritten by the response
      // once it lands, same as every other branch here.
      orderValue: Number.MAX_SAFE_INTEGER,
      announcement: 'Moved to collection.',
      preview: 'Drop to file in this collection.',
    };
  }

  // Dropped on an empty day section: append to that date.
  if (over.kind === 'day') {
    return {
      input: {
        parentTaskId: null,
        dueDate: over.date,
        scope: { kind: 'day', dueDate: over.date },
        position: Number.MAX_SAFE_INTEGER,
      },
      parentTaskId: null,
      depth: 0,
      orderValue: Number.MAX_SAFE_INTEGER,
      announcement: `Moved to ${over.date}.`,
      preview: `Drop to move to ${over.date}.`,
    };
  }

  // Dropped into a section: move to top-level of that section, keep other fields.
  if (over.kind === 'section') {
    return {
      input: {
        parentTaskId: null,
        sectionId: over.sectionId,
        scope: { kind: 'section', sectionId: over.sectionId },
        position: Number.MAX_SAFE_INTEGER, // append to end
      },
      parentTaskId: null,
      depth: 0,
      orderValue: Number.MAX_SAFE_INTEGER,
      announcement: 'Moved to section.',
      preview: 'Drop to move to this section.',
    };
  }

  // Dropped on another task row.
  if (over.taskId !== active.taskId && active.subtreeIds.includes(over.taskId)) return null;

  // On Daily the row underneath defines which day's ordering applies, so the
  // page's own scope is only a fallback for a target with no date of its own.
  const targetDay = scope.kind === 'day' ? (over.dueDate ?? scope.dueDate) : null;
  const crossesDay = targetDay !== null && targetDay !== active.dueDate;
  const crossesList = active.containerId !== over.containerId ||
    active.collectionId !== over.collectionId || active.sectionId !== over.sectionId;

  const taskDateKey = (t: Task) =>
    t.dueDate ? t.dueDate.slice(0, 10) : scope.kind === 'day' ? scope.dueDate : null;

  // Inbox and Collections render every section's tasks in one flat array, so
  // without this a row-to-row drop would resolve its position against the
  // whole page - siblings from other sections included - instead of just the
  // section the target row actually belongs to. Daily has no sections at all,
  // so this only ever narrows anything on a `collection` scope.
  const targetSectionId = scope.kind === 'collection' ? (over.sectionId ?? null) : null;

  const scopedRows = targetDay
    ? rows.filter(
        (r) =>
          r.task.dueDate === targetDay ||
          taskDateKey(r.task) === targetDay ||
          active.subtreeIds.includes(r.id),
      )
    : scope.kind === 'collection'
      ? rows.filter(
          (r) => (r.task.sectionId ?? null) === targetSectionId || active.subtreeIds.includes(r.id),
        )
      : rows;
  if (!scopedRows.some((r) => r.id === over.taskId)) return null;

  const projected = projectTaskDrop(scopedRows, active.taskId, over.taskId, offsetX);

  // Moving to another date is a coarse gesture: it covers a lot of vertical
  // distance, and the pointer drifts sideways on the way. Read as nesting
  // intent, that drift parented tasks under whatever row happened to sit above
  // the drop - a top-level parent landed as a child of a completed subtask on
  // the destination day. Arriving on a new date puts the task there at top
  // level; indenting it is a separate, deliberate drag afterwards.
  const projection = crossesDay || crossesList
    ? { parentId: null, depth: 0, position: projected.position }
    : projected;
  if (!projectionFitsSubtree(scopedRows, active.taskId, projection)) return null;

  // Same-space estimate of the server's midpoint write: siblings under the
  // projected parent, in the same scoped list the position was resolved
  // against, with the dragged subtree excluded so it cannot bracket itself.
  const orderSiblings = scopedRows.filter(
    (r) => r.parentId === projection.parentId && !active.subtreeIds.includes(r.id),
  );
  const prevSibling = orderSiblings[projection.position - 1]?.task.orderValue;
  const nextSibling = orderSiblings[projection.position]?.task.orderValue;
  const orderValue =
    prevSibling !== undefined && nextSibling !== undefined
      ? Math.floor((prevSibling + nextSibling) / 2)
      : prevSibling !== undefined
        ? prevSibling + 1000
        : nextSibling !== undefined
          ? nextSibling - 1000
          : 0;

  return {
    input: {
      parentTaskId: projection.parentId,
      ...(crossesDay ? { dueDate: targetDay } : {}),
      ...(scope.kind === 'collection' ? { sectionId: targetSectionId } : {}),
      scope: targetDay ? { kind: 'day', dueDate: targetDay } : scope,
      position: projection.position,
      ...(scope.kind === 'collection'
        ? { afterTaskId: orderSiblings[projection.position - 1]?.id ?? null }
        : {}),
    },
    parentTaskId: projection.parentId,
    depth: projection.depth,
    orderValue,
    announcement: projection.parentId
      ? `Moved under ${scopedRows.find((r) => r.id === projection.parentId)?.task.title ?? 'parent'}.`
      : 'Moved to top level.',
    preview: projection.parentId
      ? `Drop to place under ${scopedRows.find((r) => r.id === projection.parentId)?.task.title ?? 'parent'}.`
      : 'Drop to place at top level.',
  };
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
