import type { ApiTask, LabelSummary } from '../types/api';
import type { NaturalInputSubmission } from '../types/naturalInput';
import type { TaskPlaceDefaults } from '../types/task';
import { getDetectedTimeZone } from '../utils/date';
import { isSameLabel, toLabelName } from '../utils/labelName';
import { apiCreateLabel, fetchLabels, LABELS_KEY } from './labels';
import { queryClient } from './queryClient';
import { apiCreateTask } from './tasks';
import { ApiError } from './transport';

/** The colour the MCP `create_label` tool gives a label created without one. */
const NEW_LABEL_COLOR = '#adb9c1';

async function createLabel(typedName: string): Promise<LabelSummary> {
  try {
    const label = await apiCreateLabel({ name: toLabelName(typedName), color: NEW_LABEL_COLOR });
    queryClient.setQueryData<LabelSummary[]>(LABELS_KEY, (known) => known && [...known, label]);
    return label;
  } catch (err) {
    // The label list was stale, or an earlier attempt failed after this step.
    if (!(err instanceof ApiError) || err.status !== 409) throw err;
    const existing = (await fetchLabels()).find(({ name }) => isSameLabel(name, typedName));
    if (!existing) throw err;
    return existing;
  }
}

export async function createTaskFromDraft(
  { newTagNames, impliedDueDate, ...typed }: NaturalInputSubmission,
  { sectionId, parentTaskId, depth, ...place }: TaskPlaceDefaults = {},
): Promise<ApiTask> {
  const created = await Promise.all(newTagNames.map(createLabel));
  const labelIds = [...typed.labelIds, ...created.map(({ id }) => id)];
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
