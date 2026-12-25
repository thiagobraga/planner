import type { ApiTask } from '../types/api';
import type { Task } from '../types/task';
import { buildSubtreeIndex, flattenTasks } from './taskProjection';
import { scheduleFieldsFromApi } from './taskTime';

let tempCounter = 0;

/** The id of a row that is not saved yet. */
export function tempId() {
  return `temp-${++tempCounter}`;
}

export function isTempId(id: string): boolean {
  return id.startsWith('temp-');
}

export function apiToTask(t: ApiTask): Task {
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    priority: t.priority,
    collectionId: t.collectionId,
    sectionId: t.sectionId,
    statusId: t.statusId,
    parentTaskId: t.parentTaskId ?? undefined,
    dueDate: t.dueDate ?? undefined,
    ...scheduleFieldsFromApi(t),
    isCompleted: t.isCompleted,
    orderValue: t.orderValue,
    labels: t.labels,
    fields: t.fields,
    indent: t.depth,
    type: t.type,
    // Siblings with equal order values fall back to creation time; without it
    // every tie resolves arbitrarily.
    createdAt: t.createdAt,
  };
}

/** Puts the saved task where its unsaved row is, or takes the row out when the task does not belong in this list. */
export function settleRow(rows: Task[], unsavedId: string, saved?: Task): Task[] {
  if (!rows.some(({ id }) => id === unsavedId)) return rows;
  return rows
    // A refetch can bring the saved task in before the answer to its own request.
    .filter(({ id }) => id !== saved?.id)
    .flatMap((row) => (row.id !== unsavedId ? [row] : saved ? [saved] : []));
}

function subtreeIds(rows: Task[], id: string): Set<string> {
  return new Set(buildSubtreeIndex(flattenTasks(rows)).get(id));
}

/** Takes out a task that left this list, with the subtasks that went along. */
export function withoutSubtree(rows: Task[], id: string): Task[] {
  const gone = subtreeIds(rows, id);
  return rows.filter((row) => !gone.has(row.id));
}

/** Puts a saved edit on its row. The server takes subtasks along to a new day or collection, so their rows follow. */
export function settleEditedRow(rows: Task[], before: Task, saved: Task): Task[] {
  const { dueDate, collectionId, collectionName, collectionColor, collectionIsInbox, sectionId, sectionName, statusId } = saved;
  const carried = {
    ...(dueDate?.slice(0, 10) !== before.dueDate?.slice(0, 10) && { dueDate }),
    ...(collectionId !== before.collectionId && {
      collectionId, collectionName, collectionColor, collectionIsInbox, sectionId, sectionName, statusId,
    }),
  };
  const subtree = subtreeIds(rows, saved.id);
  return rows.map((row) => (row.id === saved.id ? saved : subtree.has(row.id) ? { ...row, ...carried } : row));
}
