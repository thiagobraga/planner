import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  apiClearTaskField,
  apiCreateCustomField,
  apiDeleteCustomField,
  apiSetTaskField,
  apiUpdateCustomField,
  fetchCustomFields,
} from '../api/client';
import { CUSTOM_FIELDS_KEY, taskDetailQueryKey } from '../api/detailKeys';
import type { CreateCustomFieldRequest, CustomField } from '../contracts/customField';
import type { TaskDetailDto, TaskDetailField } from '../contracts/taskDetail';
import { removeById, runOptimistic, upsertById } from '../stores/optimistic';
import type { ApiTask } from '../types/api';
import type { TaskFieldRef } from '../utils/customFields';
import { refreshTaskViews } from '../utils/taskViews';

/** The optimistic helpers match entities by `id`. */
type FieldRow = TaskDetailField & { id: string };

const toRow = (field: TaskDetailField): FieldRow => ({ ...field, id: field.fieldId });

/** Change the open task's fields at once, and undo only this change when the call really fails. */
async function editTaskFields(
  qc: QueryClient,
  taskId: string,
  apply: (rows: FieldRow[]) => FieldRow[],
  call: () => Promise<ApiTask | void>,
  onSaved?: (task: ApiTask | void) => void,
): Promise<void> {
  const queryKey = taskDetailQueryKey(taskId);
  // A load already on its way holds the old value and would land over the new one.
  await qc.cancelQueries({ queryKey });
  await runOptimistic<FieldRow, ApiTask | void>({
    state: qc.getQueryData<TaskDetailDto>(queryKey)?.task.fields.map(toRow) ?? [],
    apply,
    call,
    onApply: (next) => writeTaskFields(qc, taskId, () => next),
    onRevert: (revert) => writeTaskFields(qc, taskId, revert),
    onSuccess: onSaved,
  });
}

function writeTaskFields(qc: QueryClient, taskId: string, update: (rows: FieldRow[]) => FieldRow[]): void {
  qc.setQueryData<TaskDetailDto>(taskDetailQueryKey(taskId), (detail) =>
    detail && { ...detail, task: { ...detail.task, fields: update(detail.task.fields.map(toRow)) } });
}

/** The fields a collection offers for its tasks. */
export function useCustomFields(collectionId: string) {
  return useQuery({
    queryKey: [...CUSTOM_FIELDS_KEY, 'offered', collectionId],
    queryFn: () => fetchCustomFields(collectionId),
  });
}

/** Every field the user may change, wherever it belongs. */
export function useUsableCustomFields(enabled = true) {
  return useQuery({
    queryKey: [...CUSTOM_FIELDS_KEY, 'usable'],
    queryFn: () => fetchCustomFields(),
    enabled,
  });
}

export function useSetTaskField(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    // Offline writes go to the app's own queue, so React Query must not hold them back.
    networkMode: 'always',
    mutationFn: ({ field, value, url }: { field: TaskFieldRef; value: string; url: string | null }) =>
      editTaskFields(
        qc,
        taskId,
        (rows) => upsertById(rows, toRow({ ...field, value, url, href: null, display: value })),
        () => apiSetTaskField(taskId, field.fieldId, { value, url }),
        (task) => {
          const saved = task?.fields?.find((entry) => entry.fieldId === field.fieldId);
          if (saved) writeTaskFields(qc, taskId, (rows) => upsertById(rows, toRow(saved)));
        },
      ),
    onSettled: () => { void refreshTaskViews(qc); },
  });
}

export function useClearTaskField(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: (fieldId: string) =>
      editTaskFields(qc, taskId, (rows) => removeById(rows, fieldId), () => apiClearTaskField(taskId, fieldId)),
    onSettled: () => { void refreshTaskViews(qc); },
  });
}

/** Creates a field, or changes `field` when given one; its scope stays as it was created. */
export function useSaveCustomField(field?: CustomField) {
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: ({ collectionId, ...input }: CreateCustomFieldRequest) =>
      field ? apiUpdateCustomField(field.id, input) : apiCreateCustomField({ ...input, collectionId }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: CUSTOM_FIELDS_KEY });
      if (field) void refreshTaskViews(qc);
    },
  });
}

/** Not optimistic: it takes values from every task, so nothing disappears until the server has done it. */
export function useDeleteCustomField(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: (fieldId: string) => apiDeleteCustomField(fieldId),
    onSuccess: (_result, fieldId) => {
      writeTaskFields(qc, taskId, (rows) => removeById(rows, fieldId));
      void qc.invalidateQueries({ queryKey: CUSTOM_FIELDS_KEY });
      void refreshTaskViews(qc);
    },
  });
}
