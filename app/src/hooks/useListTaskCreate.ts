import { useCallback, type KeyboardEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createTaskFromDraft } from '../api/naturalInputCreate';
import type { ListTaskCreateOptions } from '../types/listTaskCreate';
import type { NaturalInputSubmission } from '../types/naturalInput';
import type { Task, TaskPlaceDefaults } from '../types/task';
import { blurOnEscape, getText } from '../utils/editableText';
import { nextOrderValue } from '../utils/order';
import { apiToTask, settleRow, tempId } from '../utils/taskRows';

/** New tasks typed into the list of the Inbox or of a collection. */
export function useListTaskCreate({ collectionId, tasks, setTasks, setEditingId, invalidate }: ListTaskCreateOptions) {
  const qc = useQueryClient();

  const appendRow = useCallback(
    (row: Pick<Task, 'title' | 'type' | 'sectionId'>) => {
      const id = tempId();
      setTasks((prev) => [...prev, { id, priority: 4, isCompleted: false, orderValue: nextOrderValue(prev), ...row }]);
      return id;
    },
    [setTasks],
  );

  const save = useCallback(
    async (rowId: string, submission: NaturalInputSubmission, place: TaskPlaceDefaults) => {
      try {
        const created = await createTaskFromDraft(submission, { collectionId, priority: 4, ...place });
        // Before the Inbox is known, only a new collection can be typed.
        const isHere = collectionId ? created.collectionId === collectionId : !submission.newCollectionName;
        setTasks((prev) => settleRow(prev, rowId, isHere ? apiToTask(created) : undefined));
        // Its own list can be open in the pane beside this one.
        if (!isHere) void qc.invalidateQueries({ queryKey: ['collection', created.collectionId] });
      } catch (error) {
        setTasks((prev) => settleRow(prev, rowId));
        throw error;
      }
    },
    [collectionId, qc, setTasks],
  );

  /** Adds a task at the end of the list, or of one of its sections. */
  const handleAdd = useCallback(
    async (submission: NaturalInputSubmission, sectionId?: string) => {
      const rowId = appendRow({ title: submission.title, type: 'task', sectionId });
      try {
        await save(rowId, submission, { sectionId });
      } catch (error) {
        void invalidate();
        throw error;
      }
    },
    [appendRow, invalidate, save],
  );

  /** Saves the task typed into a row that was opened empty, at the spot of that row. */
  const handleCreateRow = useCallback(
    async (rowId: string, submission: NaturalInputSubmission) => {
      setEditingId(undefined);
      const row = tasks.find(({ id }) => id === rowId);
      if (!row) return;
      setTasks((prev) => prev.map((task) => (task.id === rowId ? { ...task, title: submission.title } : task)));
      await save(rowId, submission, {
        sectionId: row.sectionId,
        parentTaskId: row.parentTaskId,
        depth: row.indent ?? 0,
        type: row.type,
        orderValue: row.orderValue,
      });
    },
    [save, setEditingId, setTasks, tasks],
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

  return { handleAdd, handleCreateRow, handleAddNoteKeyDown };
}
