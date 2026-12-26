import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  apiAddFieldValue,
  apiChangeFieldValue,
  apiClearFieldValue,
  apiCreateCustomField,
  apiDeleteCustomField,
  apiUpdateCustomField,
  fetchCustomFields,
  getCurrentUserId,
} from '../api/client';
import { CUSTOM_FIELDS_KEY, taskDetailQueryKey } from '../api/detailKeys';
import type { CreateCustomFieldRequest, CustomField } from '../contracts/customField';
import type { TaskDetailDto, TaskDetailField, TaskDetailTask } from '../contracts/taskDetail';
import { removeById, runOptimistic, upsertById } from '../stores/optimistic';
import type { ApiTask } from '../types/api';
import type { TaskFieldRef } from '../types/customField';
import { canChangeField, isFromElsewhere } from '../utils/customFields';
import { refreshTaskViews } from '../utils/taskViews';

/** Change the open task's fields at once, and undo only this change when the call really fails. */
async function editTaskFields(
  qc: QueryClient,
  taskId: string,
  apply: (rows: TaskDetailField[]) => TaskDetailField[],
  call: () => Promise<ApiTask | void>,
  onSaved?: (task: ApiTask | void) => void,
): Promise<void> {
  const queryKey = taskDetailQueryKey(taskId);
  // A load already on its way holds the old value and would land over the new one.
  await qc.cancelQueries({ queryKey });
  await runOptimistic<TaskDetailField, ApiTask | void>({
    state: qc.getQueryData<TaskDetailDto>(queryKey)?.task.fields ?? [],
    apply,
    call,
    onApply: (next) => writeTaskFields(qc, taskId, () => next),
    onRevert: (revert) => writeTaskFields(qc, taskId, revert),
    onSuccess: onSaved,
  });
}

function writeTaskFields(qc: QueryClient, taskId: string, update: (rows: TaskDetailField[]) => TaskDetailField[]): void {
  qc.setQueryData<TaskDetailDto>(taskDetailQueryKey(taskId), (detail) =>
    detail && { ...detail, task: { ...detail.task, fields: update(detail.task.fields) } });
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

/** The values of a task the viewer may change. */
export function useChangeableFields(task: Pick<TaskDetailTask, 'collectionId' | 'fields'>): TaskDetailField[] {
  const usable = useUsableCustomFields(task.fields.some((field) => isFromElsewhere(field, task.collectionId)));
  const viewer = { id: getCurrentUserId(), taskCollectionId: task.collectionId, usableFields: usable.data ?? [] };
  return task.fields.filter((field) => canChangeField(field, viewer));
}

/** Changes the value `valueId`, or without one adds a value to the field. */
export function useSaveFieldValue(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    // Offline writes go to the app's own queue, so React Query must not hold them back.
    networkMode: 'always',
    mutationFn: ({ field, valueId, value, url }: { field: TaskFieldRef; valueId?: string; value: string; url: string | null }) => {
      // Chosen here so that a value added offline can be changed before the server has seen it.
      const id = valueId ?? crypto.randomUUID();
      return editTaskFields(
        qc,
        taskId,
        (rows) => upsertById(rows, { ...field, id, value, url, href: null, display: value }),
        () => valueId
          ? apiChangeFieldValue(taskId, valueId, { value, url })
          : apiAddFieldValue(taskId, { id, fieldId: field.fieldId, value, url }),
        (task) => {
          if (!task?.fields) return;
          const saved = task.fields.find((entry) => entry.id === id);
          // The server leaves out a value the task already has.
          writeTaskFields(qc, taskId, (rows) => saved ? upsertById(rows, saved) : removeById(rows, id));
        },
      );
    },
    onSettled: () => { void refreshTaskViews(qc); },
  });
}

export function useClearFieldValue(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: (valueId: string) =>
      editTaskFields(qc, taskId, (rows) => removeById(rows, valueId), () => apiClearFieldValue(taskId, valueId)),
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
      writeTaskFields(qc, taskId, (rows) => rows.filter((row) => row.fieldId !== fieldId));
      void qc.invalidateQueries({ queryKey: CUSTOM_FIELDS_KEY });
      void refreshTaskViews(qc);
    },
  });
}
