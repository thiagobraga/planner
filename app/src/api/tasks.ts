import { request, ApiError } from './transport';
import { viewPath } from './viewQuery';
import type { ColumnQuery } from '../types/columns';
import type { ApiDailyView } from '../types/daily';
import type { ApiSection, ApiStatus, ApiTask, BoardOrder, ReorganizeMove, TaskMoveInput, TaskMoveResponse } from '../types/api';
import type { CreateTaskInput, ParsedDateInput, TaskSchedule } from '../types/task';

// Tasks ---------------------------------------------------------------------

export async function fetchInboxTasks(options: { includeCompleted?: boolean; columns?: ColumnQuery } = {}): Promise<{
  tasks: ApiTask[];
  columnTotals?: Record<string, number>;
  collectionId: string | null;
  inboxCollectionId?: string;
  sections: ApiSection[];
  statuses: ApiStatus[];
  completionStatusId: string | null;
  boardOrder: BoardOrder;
}> {
  return request(viewPath('/views/inbox', options));
}

export async function fetchDaily(from: string, to: string, columns?: ColumnQuery): Promise<ApiDailyView> {
  return request(viewPath(`/daily/${from}/${to}`, { columns }));
}

export async function apiParseDate(q: string, locale: 'en' | 'pt-BR', signal?: AbortSignal): Promise<ParsedDateInput | null> {
  const params = new URLSearchParams({ q, locale });
  try {
    return await request<ParsedDateInput>(`/dates/parse?${params}`, { signal });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export async function apiCreateTask(input: CreateTaskInput): Promise<ApiTask> {
  return request<ApiTask>('/tasks', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function apiUpdateTask(
  id: string,
  updates: Partial<Pick<ApiTask, 'title' | 'priority' | 'depth' | 'type' | 'collectionId' | 'sectionId'>> &
    Partial<TaskSchedule> & {
      parentTaskId?: string | null;
      dueTimezone?: string | null;
      deadlineTimezone?: string | null;
      /** Replaces every label the task has. */
      labelIds?: string[];
    },
): Promise<ApiTask> {
  return request<ApiTask>(`/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function apiToggleTask(id: string, isCompleted: boolean): Promise<ApiTask> {
  return request<ApiTask>(`/tasks/${id}/${isCompleted ? 'complete' : 'reopen'}`, {
    method: 'POST',
  });
}

export async function apiPostponeTask(id: string, dueDate: string): Promise<ApiTask> {
  return request<ApiTask>(`/tasks/${id}/postpone`, {
    method: 'POST',
    body: JSON.stringify({ dueDate }),
  });
}

export async function apiPostponePreview(id: string): Promise<string | null> {
  return (await request<{ dueDate: string | null }>(`/tasks/${id}/postpone`)).dueDate;
}

export async function apiDeleteTask(id: string): Promise<void> {
  await request<unknown>(`/tasks/${id}`, { method: 'DELETE' });
}

// Structural moves -----------------------------------------------------------
//
// A move is deliberately separate from `apiUpdateTask`. Update patches a task's
// own fields; move rewrites tree position, list membership and the ordering of
// everything around it, and must do so in one transaction. The legacy
// `PATCH /tasks/:id/reorder` stays live for older clients but is unused here.

export async function apiMoveTask(id: string, input: TaskMoveInput): Promise<TaskMoveResponse> {
  return request<TaskMoveResponse>(`/tasks/${id}/move`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

/** No-op for the current collection: a move would still detach a subtask and reorder the list. */
export async function apiMoveTaskToCollection(
  task: { id: string; collectionId?: string | null },
  collectionId: string,
): Promise<TaskMoveResponse | undefined> {
  if (task.collectionId === collectionId) return undefined;
  return apiMoveTask(task.id, {
    parentTaskId: null,
    collectionId,
    scope: { kind: 'collection', collectionId },
    position: Number.MAX_SAFE_INTEGER,
  });
}

/**
 * Files a task under a status, at the end of its column and still under its parent.
 * Only completing leaves the next occurrence of a repeating task, so the completion status goes through it.
 */
export async function apiSetTaskStatus(
  task: { id: string; parentTaskId?: string | null },
  status: { id: string; collectionId: string },
  completes: boolean,
): Promise<ApiTask | undefined> {
  if (completes) return apiToggleTask(task.id, true);
  const { id: statusId, collectionId } = status;
  await apiMoveTask(task.id, {
    parentTaskId: task.parentTaskId ?? null,
    collectionId,
    statusId,
    scope: { kind: 'status', collectionId, statusId },
    position: Number.MAX_SAFE_INTEGER,
  });
  return undefined;
}

export async function apiReorganizeTasks(moves: ReorganizeMove[]): Promise<{ updated: number }> {
  return request<{ updated: number }>('/tasks/reorganize', {
    method: 'POST',
    body: JSON.stringify({ moves }),
  });
}
