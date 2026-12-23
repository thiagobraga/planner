import { useCallback, type KeyboardEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createTaskFromDraft } from '../api/naturalInputCreate';
import type { ListTaskCreateOptions } from '../types/listTaskCreate';
import type { NaturalInputSubmission } from '../types/naturalInput';
import type { Task } from '../types/task';
import { blurOnEscape, getText } from '../utils/editableText';
import { nextOrderValue } from '../utils/order';
import { apiToTask, settleRow, tempId } from '../utils/taskRows';

/** New tasks typed into the list of the Inbox or of a collection. */
export function useListTaskCreate({ collectionId, setTasks, setEditingId, invalidate }: ListTaskCreateOptions) {
  const qc = useQueryClient();

  const appendRow = useCallback(
    (row: Pick<Task, 'title' | 'type' | 'sectionId'>) => {
      const id = tempId();
      setTasks((prev) => [...prev, { id, priority: 4, isCompleted: false, orderValue: nextOrderValue(prev), ...row }]);
      return id;
    },
    [setTasks],
  );

  /** Adds a task at the end of the list, or of one of its sections. */
  const handleAdd = useCallback(
    async (submission: NaturalInputSubmission, sectionId?: string) => {
      const rowId = appendRow({ title: submission.title, type: 'task', sectionId });
      try {
        const created = await createTaskFromDraft(submission, { collectionId, sectionId, priority: 4 });
        // Another collection can only be typed once the collections, the Inbox among them, are known.
        const isHere = !collectionId || created.collectionId === collectionId;
        setTasks((prev) => settleRow(prev, rowId, isHere ? apiToTask(created) : undefined));
        // Its own list can be open in the pane beside this one.
        if (!isHere) void qc.invalidateQueries({ queryKey: ['collection', created.collectionId] });
      } catch (error) {
        setTasks((prev) => settleRow(prev, rowId));
        void invalidate();
        throw error;
      }
    },
    [appendRow, collectionId, invalidate, qc, setTasks],
  );

  /** A leading '-' opens a note instead of a task, as it does on Daily. */
  const handleAddNoteKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      blurOnEscape(event);
      if (event.key !== '-' || getText(event.currentTarget) !== '') return;
      event.preventDefault();
      setEditingId(appendRow({ title: '', type: 'note' }));
    },
    [appendRow, setEditingId],
  );

  return { handleAdd, handleAddNoteKeyDown };
}
