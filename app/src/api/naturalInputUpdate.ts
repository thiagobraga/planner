import type { ApiTask } from '../types/api';
import type { NaturalInputSubmission } from '../types/naturalInput';
import type { Task } from '../types/task';
import { getDetectedTimeZone } from '../utils/date';
import { apiMoveTaskToCollection, apiUpdateTask } from './tasks';
import { createTypedLabels } from './typedLabels';

type EditedTask = Pick<Task, 'id' | 'collectionId' | 'dueDate' | 'labels'>;

type TypedLabels = Pick<NaturalInputSubmission, 'labelIds' | 'newTagNames'>;

/** The whole set the task ends up with, because the API replaces it. */
async function labelIdsWith(typed: TypedLabels, { labels }: EditedTask): Promise<string[]> {
  // A row patched by a sync event can lack its labels. Sending only the typed
  // ones would delete the others.
  if (!labels) throw new Error('The labels this task has are unknown');
  return [...new Set([...labels.map(({ id }) => id), ...(await createTypedLabels(typed))])];
}

/**
 * Saves an edited title and the fields typed in it. The title goes last, in one
 * request with the fields: if an earlier step fails, the task keeps its old
 * title and saving again is safe.
 */
export async function updateTaskFromDraft(
  task: EditedTask,
  { labelIds, newTagNames, collectionId, impliedDueDate, ...typed }: NaturalInputSubmission,
): Promise<ApiTask> {
  const hasTags = labelIds.length > 0 || newTagNames.length > 0;
  const labels = hasTags && { labelIds: await labelIdsWith({ labelIds, newTagNames }, task) };
  if (collectionId) await apiMoveTaskToCollection(task, collectionId);

  const zone = getDetectedTimeZone();
  return apiUpdateTask(task.id, {
    ...typed,
    ...labels,
    ...(!task.dueDate && impliedDueDate && { dueDate: impliedDueDate }),
    ...(typed.dueTime && { dueTimezone: zone }),
    ...(typed.deadlineTime && { deadlineTimezone: zone }),
  });
}
