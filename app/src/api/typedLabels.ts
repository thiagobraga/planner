import type { LabelSummary } from '../types/api';
import type { NaturalInputSubmission } from '../types/naturalInput';
import { isSameLabel, labelKey, toLabelName } from '../utils/labelName';
import { apiCreateLabel, fetchLabels, LABELS_KEY } from './labels';
import { queryClient } from './queryClient';
import { shareCalls } from './shareCalls';
import { ApiError } from './transport';

/** The colour the MCP `create_label` tool gives a label created without one. */
const NEW_LABEL_COLOR = '#adb9c1';

/** Creates a tag, or finds the one that already has the name. */
export const createLabel = shareCalls(async (typedName: string): Promise<LabelSummary> => {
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
}, labelKey);

/** Ids of every typed tag, once the new ones are created. */
export async function createTypedLabels({
  labelIds,
  newTagNames,
}: Pick<NaturalInputSubmission, 'labelIds' | 'newTagNames'>): Promise<string[]> {
  const created = await Promise.all(newTagNames.map(createLabel));
  return [...labelIds, ...created.map(({ id }) => id)];
}
