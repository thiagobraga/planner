import { useCallback } from 'react';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiMoveTaskToCollection, apiMoveTaskToStatus, apiToggleTask, apiUpdateTask } from '../api/client';
import { taskDetailQueryKey } from '../api/detailKeys';
import { fetchLabelsToReplace, queueTaskEdit } from '../api/taskEdits';
import type { TaskDetailDto } from '../contracts/taskDetail';
import { useI18n } from '../i18n/I18nContext';
import { showNotice } from '../stores/noticeStore';
import type { ApiTask } from '../types/api';
import type { TranslationKey } from '../types/i18n';
import type { Task } from '../types/task';
import type { EditableTask, EditTask, TaskEdit, TaskRowsSetter } from '../types/taskEdit';
import { editDetail, editRow, isCurrentValue, undoDetailEdit, undoRowEdit, withLabel } from '../utils/taskEdit';
import { withTimeZones } from '../utils/taskTime';
import { refreshTaskViews, TASK_VIEW_KEYS } from '../utils/taskViews';

const EDIT_KEY = ['task-edit'];

const FAILED: Record<TaskEdit['kind'], TranslationKey> = {
  priority: 'taskEdit.priorityFailed',
  type: 'taskEdit.typeFailed',
  schedule: 'taskEdit.scheduleFailed',
  label: 'taskEdit.labelFailed',
  collection: 'taskEdit.collectionFailed',
  status: 'taskEdit.statusFailed',
};

async function save(qc: QueryClient, task: EditableTask, edit: TaskEdit): Promise<Partial<ApiTask> | undefined> {
  switch (edit.kind) {
    case 'priority': return apiUpdateTask(task.id, { priority: edit.priority });
    case 'type': return apiUpdateTask(task.id, { type: edit.type });
    case 'schedule': return apiUpdateTask(task.id, withTimeZones(edit.schedule));
    case 'label': {
      const known = qc.getQueryData<TaskDetailDto>(taskDetailQueryKey(task.id))?.task.labels;
      const labels = withLabel(await fetchLabelsToReplace(task.id, known), edit.label, edit.on);
      return apiUpdateTask(task.id, { labelIds: labels.map(({ id }) => id) });
    }
    case 'collection':
      await apiMoveTaskToCollection(task, edit.collection.id);
      return { collectionId: edit.collection.id };
    case 'status':
      // Only completing leaves the next occurrence of a repeating task; a move to the same status ends the series.
      if (edit.completes) return apiToggleTask(task.id, true);
      await apiMoveTaskToStatus(task, edit.status);
      return undefined;
  }
}

function showEdit(qc: QueryClient, taskId: string, edit: TaskEdit, setRows?: TaskRowsSetter): () => void {
  const queryKey = taskDetailQueryKey(taskId);
  const detailBefore = qc.getQueryData<TaskDetailDto>(queryKey);
  if (detailBefore) qc.setQueryData<TaskDetailDto>(queryKey, editDetail(detailBefore, edit));

  let rowBefore: Task | undefined;
  setRows?.((rows) => rows.map((row) => {
    if (row.id !== taskId) return row;
    rowBefore = row;
    return editRow(row, edit);
  }));

  return () => {
    if (detailBefore) qc.setQueryData<TaskDetailDto>(queryKey, (current) => current && undoDetailEdit(current, detailBefore, edit));
    setRows?.((rows) => rows.map((row) => (row.id === taskId && rowBefore ? undoRowEdit(row, rowBefore, edit) : row)));
  };
}

export function useTaskEdit(setRows?: TaskRowsSetter): EditTask {
  const qc = useQueryClient();
  const { t } = useI18n();
  const { mutate } = useMutation({
    mutationKey: EDIT_KEY,
    // Offline writes go to the app's own queue, so React Query must not hold them back.
    networkMode: 'always',
    onMutate: async ({ task, edit }: { task: EditableTask; edit: TaskEdit }) => {
      // A load already on its way holds the old value and would land over the new one. A first load has nothing to go back to.
      await Promise.all(TASK_VIEW_KEYS.map((queryKey) =>
        qc.cancelQueries({ queryKey, predicate: (query) => query.state.data !== undefined })));
      return showEdit(qc, task.id, edit, setRows);
    },
    mutationFn: ({ task, edit }) => queueTaskEdit(task.id, () => save(qc, task, edit)),
    onError: (_error, { edit }, undo) => {
      undo?.();
      showNotice(t(FAILED[edit.kind]));
    },
    onSettled: () => {
      const isLastPendingEdit = qc.isMutating({ mutationKey: EDIT_KEY }) === 1;
      if (isLastPendingEdit) void refreshTaskViews(qc);
    },
  });

  return useCallback((task, edit) => {
    if (!isCurrentValue(task, edit)) mutate({ task, edit });
  }, [mutate]);
}
