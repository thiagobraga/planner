import { useCallback, type Dispatch, type KeyboardEvent, type RefObject, type SetStateAction } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createTaskFromDraft } from '../api/naturalInputCreate';
import type { ApiCollection } from '../types/api';
import type { DaySection } from '../types/daily';
import type { NaturalInputSubmission } from '../types/naturalInput';
import type { Task, TaskPlaceDefaults } from '../types/task';
import { nextOrderValue } from '../utils/order';
import { apiToTask, withCollectionName } from '../utils/dailySections';
import { blurOnEscape, getText } from '../utils/editableText';
import { insertAdjacentDailyRow, nextDailyTempId } from '../utils/dailyTaskMutations';
import { settleRow } from '../utils/taskRows';

export function useDailyTaskCreate(opts: {
  todayKey: string;
  sectionsRef: RefObject<DaySection[]>;
  updateSections: (updater: (prev: DaySection[]) => DaySection[]) => void;
  setAllTasks: (updater: (prev: Task[]) => Task[]) => void;
  setEditingId: Dispatch<SetStateAction<string | undefined>>;
  setSelectedId: Dispatch<SetStateAction<string | undefined>>;
}) {
  const { todayKey, sectionsRef, updateSections, setAllTasks, setEditingId, setSelectedId } = opts;
  const qc = useQueryClient();

  const createTask = useCallback(
    async (submission: NaturalInputSubmission, place: TaskPlaceDefaults) => {
      const created = apiToTask(await createTaskFromDraft(submission, { priority: 4, type: 'task', ...place }));
      return withCollectionName(created, qc.getQueryData<ApiCollection[]>(['collections']));
    },
    [qc],
  );

  const appendRow = useCallback(
    (dueDate: string, row: Pick<Task, 'title' | 'type'>) => {
      const id = nextDailyTempId();
      const orderValue = nextOrderValue(sectionsRef.current.find(({ key }) => key === dueDate)?.tasks ?? []);
      setAllTasks((prev) => [...prev, { id, dueDate, orderValue, priority: 4, isCompleted: false, ...row }]);
      return { id, orderValue };
    },
    [sectionsRef, setAllTasks],
  );

  const handleAddBelow = useCallback(
    (afterId: string) => {
      const tid = nextDailyTempId();
      updateSections((prev) => insertAdjacentDailyRow(prev, afterId, 'below', tid));
      setEditingId(tid);
      setSelectedId(tid);
    },
    [setEditingId, setSelectedId, updateSections],
  );

  const handleAddAbove = useCallback(
    (beforeId: string) => {
      const tid = nextDailyTempId();
      updateSections((prev) => insertAdjacentDailyRow(prev, beforeId, 'above', tid));
      setEditingId(tid);
      setSelectedId(tid);
    },
    [setEditingId, setSelectedId, updateSections],
  );

  /** Adds a task at the end of a day. */
  const handleAdd = useCallback(
    async (dueDate: string, submission: NaturalInputSubmission) => {
      const row = appendRow(dueDate, { title: submission.title, type: 'task' });
      try {
        const created = await createTask(submission, { dueDate, orderValue: row.orderValue });
        setAllTasks((prev) => settleRow(prev, row.id, created));
      } catch (error) {
        setAllTasks((prev) => settleRow(prev, row.id));
        throw error;
      }
    },
    [appendRow, createTask, setAllTasks],
  );

  const handleBoardCreate = useCallback(
    async (submission: NaturalInputSubmission, dueDate?: string) => {
      const created = await createTask(submission, { dueDate });
      // An older board response must not replace the card we just saved.
      await qc.cancelQueries({ queryKey: ['daily'] });
      setAllTasks((tasks) => [...tasks.filter((task) => task.id !== created.id), created]);
      qc.invalidateQueries({ queryKey: ['inbox'] });
      qc.invalidateQueries({ queryKey: ['collection'] });
      return created;
    },
    [createTask, qc, setAllTasks],
  );

  /** A leading '-' opens a note instead of a task. */
  const handleAddTodayKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      blurOnEscape(e);
      if (e.key !== '-' || getText(e.currentTarget) !== '') return;
      e.preventDefault();
      setEditingId(appendRow(todayKey, { title: '', type: 'note' }).id);
    },
    [appendRow, setEditingId, todayKey],
  );

  return { handleAddBelow, handleAddAbove, handleAdd, handleBoardCreate, handleAddTodayKeyDown };
}
