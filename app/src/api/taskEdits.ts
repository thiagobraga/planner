import type { ApiTask, LabelSummary } from '../types/api';
import { isOnline } from '../utils/offlineQueue';
import { fetchTaskDetail } from './details';

type Saved = Partial<ApiTask> | undefined;

const lastEdits = new Map<string, Promise<Saved>>();

export async function queueTaskEdit<T extends Saved>(taskId: string, save: (last: Saved) => Promise<T>): Promise<T> {
  const last = lastEdits.get(taskId);
  const edit = (async () => save(await last?.catch(() => undefined)))();
  lastEdits.set(taskId, edit);
  try {
    return await edit;
  } finally {
    if (lastEdits.get(taskId) === edit) lastEdits.delete(taskId);
  }
}

export async function fetchLabelsToReplace(taskId: string, known: LabelSummary[] | undefined): Promise<LabelSummary[]> {
  if (known && !isOnline()) return known;
  return (await fetchTaskDetail(taskId)).task.labels;
}
