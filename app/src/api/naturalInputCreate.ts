import type { ApiTask } from '../types/api';
import type { NaturalInputSubmission } from '../types/naturalInput';
import type { TaskPlaceDefaults } from '../types/task';
import { getDetectedTimeZone } from '../utils/date';
import { apiCreateTask, apiMoveTask } from './tasks';
import { typedCollectionId } from './typedCollection';
import { createTypedLabels } from './typedLabels';

/** A move, because the API gives a new task no status. */
async function fileUnderStatus(task: ApiTask, statusId: string): Promise<ApiTask> {
  const { id, collectionId } = task;
  await apiMoveTask(id, {
    parentTaskId: null,
    collectionId,
    statusId,
    scope: { kind: 'status', collectionId, statusId },
    position: Number.MAX_SAFE_INTEGER,
  });
  return { ...task, statusId };
}

export async function createTaskFromDraft(
  { newTagNames, impliedDueDate, collectionId: knownCollectionId, newCollectionName, ...typed }: NaturalInputSubmission,
  { collectionId, sectionId, parentTaskId, depth, orderValue, statusId, ...place }: TaskPlaceDefaults = {},
): Promise<ApiTask> {
  const labelIds = await createTypedLabels({ labelIds: typed.labelIds, newTagNames });
  const typedCollection = await typedCollectionId({ collectionId: knownCollectionId, newCollectionName });
  const zone = getDetectedTimeZone();
  const leavesCollection = typedCollection !== undefined && typedCollection !== collectionId;

  const created = await apiCreateTask({
    ...place,
    // These belong to one collection. The API would even ignore a typed
    // collection in favour of the parent's.
    ...(leavesCollection ? {} : { sectionId, parentTaskId, depth, orderValue }),
    ...typed,
    collectionId: typedCollection ?? collectionId,
    dueDate: typed.dueDate ?? place.dueDate ?? impliedDueDate,
    priority: typed.priority ?? place.priority,
    dueTimezone: typed.dueTime ? zone : undefined,
    deadlineTimezone: typed.deadlineTime ? zone : undefined,
    labelIds: labelIds.length > 0 ? labelIds : undefined,
  });

  return statusId && !leavesCollection ? fileUnderStatus(created, statusId) : created;
}
