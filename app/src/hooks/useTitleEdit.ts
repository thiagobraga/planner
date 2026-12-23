import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiDeleteTask } from '../api/client';
import { hasTypedFields, updateTaskFromDraft } from '../api/naturalInputUpdate';
import { patchById, removeById, runOptimistic } from '../stores/optimistic';
import type { ApiCollection, ApiTask } from '../types/api';
import type { NaturalInputSubmission } from '../types/naturalInput';
import type { Task } from '../types/task';
import type { TitleEditOptions } from '../types/titleEdit';
import { holdsWork } from '../utils/deleteGuard';
import { settleEditedRow, withoutSubtree } from '../utils/taskRows';

/** Saves the title of a row together with the fields typed into it, and puts the row where they send it. */
export function useTitleEdit({ collectionId, getRows, setRows, setEditingId, refresh, toRow }: TitleEditOptions) {
  const qc = useQueryClient();

  return useCallback(
    async (taskId: string, submission: NaturalInputSubmission): Promise<Task | undefined> => {
      const rows = getRows();
      const before = rows.find(({ id }) => id === taskId);
      setEditingId(undefined);
      if (!before) return undefined;

      const { title } = submission;
      if (!title) {
        // Clearing a title never takes subtasks or notes with it; the rename is dropped instead.
        if (holdsWork(before, rows)) return undefined;
        setRows((prev) => removeById(prev, taskId));
        await apiDeleteTask(taskId).catch(refresh);
        return undefined;
      }

      try {
        // Offline it holds only what was sent.
        const answer: Partial<ApiTask> = await runOptimistic({
          state: rows,
          apply: (current) => patchById(current, taskId, { title }),
          call: () => updateTaskFromDraft(before, submission),
          onApply: (next) => setRows(() => next),
          onRevert: setRows,
        });
        if (!hasTypedFields(submission)) return { ...before, title };

        const landedIn = submission.collectionId ?? before.collectionId ?? '';
        const saved = toRow({ ...before, depth: before.indent ?? 0, collectionId: landedIn, ...answer }, before);
        const isHere = !collectionId || saved.collectionId === collectionId;
        setRows((prev) => (isHere ? settleEditedRow(prev, before, saved) : withoutSubtree(prev, taskId)));
        if (saved.collectionId !== before.collectionId) {
          const collections = qc.getQueryData<ApiCollection[]>(['collections']);
          const isInbox = collections?.find(({ id }) => id === saved.collectionId)?.isInbox;
          void qc.invalidateQueries({ queryKey: isInbox ? ['inbox'] : ['collection', saved.collectionId] });
        }
        return saved;
      } catch (error) {
        // The task may have moved already, and a refetch would take its row away with the error on it.
        if (!submission.collectionId) refresh();
        throw error;
      }
    },
    [collectionId, getRows, qc, refresh, setEditingId, setRows, toRow],
  );
}
