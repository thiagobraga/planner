import { useCallback, useRef, useState } from 'react';
import type {
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
} from '@dnd-kit/core';
import { usePlannerDrag, usePlannerDragHandlers } from '../contexts/usePlannerDrag';
import { flattenTasks } from '../utils/taskProjection';
import { applyMoveLocally, resolveMove } from '../utils/taskMoveResolution';
import { apiMoveTask } from '../api/client';
import { trackMove } from '../utils/moveEcho';
import type { CollectionDropData, DayDropData, NoDateDropData, SectionDropData, TaskDragData } from '../types/drag';
import type { Task, UseTaskDragOptions } from '../types/task';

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
 * Turns a drag gesture over a task list into a structural move.
 *
 * Optimistic by design: the projected result is applied immediately and the
 * server response is authoritative only if it disagrees. A failed request
 * restores the pre-drag snapshot rather than leaving the row where the user
 * dropped it, because a silently-wrong order that survives reload is worse than
 * a visible snap-back.
 */
export function useTaskDrag({ enabled = true, tasks, setTasks, scope, onError, onMoved }: UseTaskDragOptions) {
  // `indentOffset` is the provider's own tracker, quantised to whole steps.
  // This hook deliberately keeps no tracker of its own: the preview renders
  // from the provider's state and the commit reads this, so the two cannot
  // drift apart the way two separately-updated trackers did.
  const { setOverlay, announce, indentOffset } = usePlannerDrag();
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const snapshot = useRef<Task[] | null>(null);
  /** Last spoken hover target, so an unchanged projection is not repeated. */
  const lastPreview = useRef<string | null>(null);

  const rows = flattenTasks(tasks);

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      const data = event.active.data.current as TaskDragData | undefined;
      if (!data) return;
      const id = data.taskId;
      setActiveDragId(id);
      snapshot.current = tasks;
      lastPreview.current = null;

      const descendants = Math.max(0, data.subtreeIds.length - 1);
      const title = tasks.find((t) => t.id === id)?.title ?? '';
      setOverlay({ title, descendantCount: descendants });
      announce(
        descendants > 0
          ? `Picked up ${title} with ${descendants} subtask${descendants === 1 ? '' : 's'}.`
          : `Picked up ${title}.`,
      );
    },
    [tasks, setOverlay, announce],
  );

  /**
   * Speak the target the row would land on if released now.
   *
   * Fires only when the hovered target changes, so this stays quiet during a
   * continuous pointer drag rather than narrating every frame.
   */
  const handleDragOver = useCallback(
    (event: DragOverEvent) => {
      const active = event.active.data.current as TaskDragData | undefined;
      const over = event.over?.data.current as
        | TaskDragData
        | DayDropData
        | NoDateDropData
        | CollectionDropData
        | SectionDropData
        | undefined;
      if (!active) return;

      // Rebasing on each new hovered row happens in the provider, which owns the
      // one tracker both the preview and the commit read.
      if (!over) {
        if (lastPreview.current !== null) {
          lastPreview.current = null;
          announce('No drop target.');
        }
        return;
      }

      const move = resolveMove({ rows, active, over, offsetX: indentOffset(), scope });
      const message = move?.preview ?? 'That is not a valid place to drop this task.';
      if (lastPreview.current === message) return;
      lastPreview.current = message;
      announce(message);
    },
    [rows, scope, announce, indentOffset],
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const active = event.active.data.current as TaskDragData | undefined;
      const over = event.over?.data.current as
        | TaskDragData
        | DayDropData
        | NoDateDropData
        | CollectionDropData
        | SectionDropData
        | undefined;
      setActiveDragId(null);
      lastPreview.current = null;
      if (!active) return;

      const before = snapshot.current ?? tasks;
      snapshot.current = null;

      if (!over) {
        announce('Move cancelled.');
        return;
      }

      // A touch hold picks the row up before any movement; letting go without
      // moving must not be read as a drop on whatever the pointer rests on.
      if (event.delta && event.delta.x === 0 && event.delta.y === 0) {
        announce('Left where it was.');
        return;
      }

      // A temporary row has no server id yet, so a move would be addressed to a
      // task the API has never seen.
      if (active.taskId.startsWith('temp-')) {
        announce('This task is still being created. Try again in a moment.');
        return;
      }

      const move = resolveMove({ rows, active, over, offsetX: indentOffset(), scope });
      if (!move) {
        announce('That is not a valid place to drop this task.');
        return;
      }

      if (over.kind === 'task' && over.taskId === active.taskId && move.parentTaskId === (active.parentTaskId ?? null)) {
        announce('Left where it was.');
        return;
      }

      setTasks(() => applyMoveLocally(before, active, move));

      // Ignore this move's own broadcast until the request settles; the optimistic
      // state is already ahead of it.
      const untrack = trackMove(active.subtreeIds);

      apiMoveTask(active.taskId, move.input)
        .then((res) => {
          // Patch authoritative depth, parent, collection, date and order from
          // the server - the projection is a prediction, not the source of truth.
          setTasks((prev) => {
            const byId = new Map([...res.moved, ...res.reordered].map((t) => [t.id, t]));
            return prev.map((t) => {
              const authoritative = byId.get(t.id);
              if (!authoritative) return t;

              const parentTaskId = authoritative.parentTaskId ?? undefined;
              const dueDate = toISODate(authoritative.dueDate);
              const indent = authoritative.depth ?? t.indent;

              // Same reference when nothing actually changed, so TaskItem's
              // React.memo can skip re-rendering this row - the trimmed payload
              // is wasted if every patched task still gets a fresh reference.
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
          });
          announce(move.announcement);
          onMoved?.();
        })
        .catch(() => {
          setTasks(() => before);
          announce('Move failed. The task returned to its original position.');
          onError?.();
        })
        .finally(untrack);
    },
    [rows, tasks, scope, setTasks, announce, onError, onMoved, indentOffset],
  );

  const handleDragCancel = useCallback(() => {
    // Nothing to undo: the optimistic move is only applied on drop, and cancel
    // and end are mutually exclusive. So cancelling deliberately leaves task
    // state untouched rather than reassigning it - Escape puts the row back
    // exactly where it was, changing nothing.
    //
    // (Restoring here previously passed `() => snapshot.current` to the setter
    // and nulled the ref on the next line. React runs that updater later, by
    // which point it returned null and blanked the page.)
    snapshot.current = null;
    lastPreview.current = null;
    setActiveDragId(null);
  }, []);

  usePlannerDragHandlers('task', {
    onDragStart: handleDragStart,
    onDragOver: handleDragOver,
    onDragEnd: handleDragEnd,
    onDragCancel: handleDragCancel,
  }, { enabled });

  return { activeDragId };
}
