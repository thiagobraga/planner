import type { ApiTask } from '../types/api';
import type { NaturalInputSubmission } from '../types/naturalInput';
import type { Task } from '../types/task';
import { getDetectedTimeZone } from '../utils/date';
import { fetchTaskDetail } from './details';
import { apiMoveTaskToCollection, apiUpdateTask } from './tasks';
import { typedCollectionId } from './typedCollection';
import { createTypedLabels } from './typedLabels';

type EditedTask = Pick<Task, 'id' | 'collectionId' | 'dueDate' | 'labels'>;

type TypedLabels = Pick<NaturalInputSubmission, 'labelIds' | 'newTagNames'>;

/** Whether an edit added anything to the title besides words. */
export function hasTypedFields(submission: NaturalInputSubmission): boolean {
  return Object.entries(submission).some(([key, value]) => key !== 'title' && !(Array.isArray(value) && value.length === 0));
}

/** The whole set the task ends up with, because the API replaces it. */
async function labelIdsWith(typed: TypedLabels, task: EditedTask): Promise<string[]> {
  // Daily loads its rows without labels, and sending only the typed ones would delete the others.
  const labels = task.labels ?? (await fetchTaskDetail(task.id)).task.labels;
  return [...new Set([...labels.map(({ id }) => id), ...(await createTypedLabels(typed))])];
}

/**
 * The title goes last, in one request with the fields: if an earlier step
 * fails, the task keeps its old title and saving again is safe.
 */
async function saveDraft(
  task: EditedTask,
  { labelIds, newTagNames, collectionId: knownCollectionId, newCollectionName, impliedDueDate, ...typed }: NaturalInputSubmission,
): Promise<ApiTask> {
  const hasTags = labelIds.length > 0 || newTagNames.length > 0;
  const labels = hasTags && { labelIds: await labelIdsWith({ labelIds, newTagNames }, task) };
  const collectionId = await typedCollectionId({ collectionId: knownCollectionId, newCollectionName });
  if (collectionId) await apiMoveTaskToCollection(task, collectionId);

  const zone = getDetectedTimeZone();
  const saved = await apiUpdateTask(task.id, {
    ...typed,
    ...labels,
    ...(!task.dueDate && impliedDueDate && { dueDate: impliedDueDate }),
    ...(typed.dueTime && { dueTimezone: zone }),
    ...(typed.deadlineTime && { deadlineTimezone: zone }),
  });
  // Offline the answer holds only what was sent.
  return collectionId ? { ...saved, collectionId } : saved;
}

const savesOnTheirWay = new Map<string, { saved: Promise<ApiTask> }>();

/**
 * Saves an edited title and the fields typed in it. Edits of one task go one
 * after the other: `task` can be older than the tags the last edit added, and
 * the API replaces the whole set.
 */
export async function updateTaskFromDraft(task: EditedTask, submission: NaturalInputSubmission): Promise<ApiTask> {
  const lastSave = savesOnTheirWay.get(task.id);
  const save = (async () => {
    const { labels, collectionId, dueDate } = { ...task, ...(await lastSave?.saved.catch(() => undefined)) };
    return saveDraft({ id: task.id, labels, collectionId, dueDate }, submission);
  })();
  const entry = { saved: save };
  savesOnTheirWay.set(task.id, entry);
  try {
    return await save;
  } finally {
    if (savesOnTheirWay.get(task.id) === entry) savesOnTheirWay.delete(task.id);
  }
}
