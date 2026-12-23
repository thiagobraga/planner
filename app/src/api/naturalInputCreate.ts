import type { ApiTask } from '../types/api';
import type { NaturalInputSubmission } from '../types/naturalInput';
import type { TaskPlaceDefaults } from '../types/task';
import { getDetectedTimeZone } from '../utils/date';
import { apiCreateTask } from './tasks';
import { createTypedLabels } from './typedLabels';

export async function createTaskFromDraft(
  { newTagNames, impliedDueDate, ...typed }: NaturalInputSubmission,
  { sectionId, parentTaskId, depth, ...place }: TaskPlaceDefaults = {},
): Promise<ApiTask> {
  const labelIds = await createTypedLabels({ labelIds: typed.labelIds, newTagNames });
  const zone = getDetectedTimeZone();

  return apiCreateTask({
    ...place,
    // A section and a parent belong to one collection. The API would even
    // ignore a typed collection in favour of the parent's.
    ...(typed.collectionId ? {} : { sectionId, parentTaskId, depth }),
    ...typed,
    collectionId: typed.collectionId ?? place.collectionId,
    dueDate: typed.dueDate ?? place.dueDate ?? impliedDueDate,
    priority: typed.priority ?? place.priority,
    dueTimezone: typed.dueTime ? zone : undefined,
    deadlineTimezone: typed.deadlineTime ? zone : undefined,
    labelIds: labelIds.length > 0 ? labelIds : undefined,
  });
}
