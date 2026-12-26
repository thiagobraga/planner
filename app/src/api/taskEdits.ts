import type { ApiTask, LabelSummary } from '../types/api';
import { isOnline } from '../utils/offlineQueue';
import { fetchTaskDetail } from './details';

type Saved = Partial<ApiTask> | undefined;

const lastEdits = new Map<string, Promise<Saved>>();

/**
 * Runs the edits of one task one after the other. Each gets the answer to the
 * one before it, when that one worked, because what its caller knows of the
 * task can be older.
 */
export async function inTaskTurn<T extends Saved>(taskId: string, save: (last: Saved) => Promise<T>): Promise<T> {
  const last = lastEdits.get(taskId);
  const edit = (async () => save(await last?.catch(() => undefined)))();
  lastEdits.set(taskId, edit);
  try {
    return await edit;
  } finally {
    if (lastEdits.get(taskId) === edit) lastEdits.delete(taskId);
  }
}

/**
 * The labels a task has right now, to be read just before writing them: the API
 * replaces the whole set, so one left out is deleted. What the caller knows can
 * be old and counts only offline.
 */
export async function currentLabels(taskId: string, known: LabelSummary[] | undefined): Promise<LabelSummary[]> {
  if (known && !isOnline()) return known;
  return (await fetchTaskDetail(taskId)).task.labels;
}
