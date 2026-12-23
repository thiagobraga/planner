import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { apiDeleteTask, apiToggleTask, apiUpdateTask } from '../api/client';
import type { Preferences } from '../types/api';
import type { DaySection } from '../types/daily';
import type { Task, TaskSchedule } from '../types/task';
import type { TaskIndentHandler } from '../types/taskIndent';
import { resolveTaskIndent } from '../utils/taskIndent';
import { persistTaskIndent } from '../utils/persistTaskIndent';
import { applySchedule, withTimeZones } from '../utils/taskTime';
import { apiToTask } from '../utils/dailySections';
import { confirmTaskDelete, holdsWork } from '../utils/deleteGuard';
import { useI18n } from '../i18n/I18nContext';
import {
  patchDailyTask,
  removeDailyTask,
} from '../utils/dailyTaskMutations';
import { useDailyTaskCreate } from './useDailyTaskCreate';
import { runOptimistic } from '../stores/optimistic';

export function useDailyTaskActions(opts: {
  todayKey: string;
  prefs: Preferences | undefined;
  sections: DaySection[];
  setSections: Dispatch<SetStateAction<DaySection[]>>;
  setAllTasks: (updater: (prev: Task[]) => Task[]) => void;
  refreshDaily: () => void;
}) {
  const { todayKey, prefs, sections, setSections, setAllTasks, refreshDaily } = opts;
  const { t } = useI18n();

  const [editingId, setEditingId] = useState<string>();
  const [, setSelectedId] = useState<string>();
  const [indentError, setIndentError] = useState(false);

  const sectionsRef = useRef(sections);
  // Before paint: a click on a row that just appeared must see that row, or undoing a
  // failed change restores the list from before it.
  useLayoutEffect(() => {
    sectionsRef.current = sections;
  }, [sections]);

  const updateSections = useCallback(
    (updater: (prev: DaySection[]) => DaySection[]) => {
      setSections(updater);
    },
    [setSections],
  );

  const createActions = useDailyTaskCreate({
    todayKey,
    sectionsRef,
    updateSections,
    setAllTasks,
    setEditingId,
    setSelectedId,
  });

  const handleToggle = useCallback(
    (id: string) => {
      const prevSections = sectionsRef.current;
      const task = prevSections.flatMap((s) => s.tasks).find((t) => t.id === id);
      const wasCompleted = task?.isCompleted ?? false;
      const hideCompleted = prefs?.hideCompletedTasks ?? false;
      const removeOnComplete = hideCompleted && !wasCompleted;

      updateSections((prev) =>
        removeOnComplete ? removeDailyTask(prev, id) : patchDailyTask(prev, id, { isCompleted: !wasCompleted }),
      );

      if (!id.startsWith('temp-')) {
        apiToggleTask(id, !wasCompleted).catch(() => {
          setSections(prevSections);
          refreshDaily();
        });
      }
    },
    [prefs?.hideCompletedTasks, refreshDaily, setSections, updateSections],
  );

  const handleStartEdit = useCallback((id: string) => {
    setEditingId(id);
  }, []);

  const handleEditCommit = useCallback(
    (id: string, title: string) => {
      const trimmed = title.trim();
      const all = sectionsRef.current.flatMap((s) => s.tasks);
      setEditingId(undefined);
      if (!trimmed) {
        // Clearing a title never takes subtasks or notes with it; the rename is dropped instead.
        if (holdsWork(all.find((t) => t.id === id), all)) return;
        updateSections((prev) => removeDailyTask(prev, id));
        apiDeleteTask(id).catch(() => refreshDaily());
        return;
      }

      updateSections((prev) => patchDailyTask(prev, id, { title: trimmed }));
      apiUpdateTask(id, { title: trimmed }).catch(() => refreshDaily());
    },
    [refreshDaily, updateSections],
  );

  const handleEditCancel = useCallback(
    (id: string) => {
      setEditingId(undefined);
      if (id.startsWith('temp-')) {
        updateSections((prev) => removeDailyTask(prev, id));
      }
    },
    [updateSections],
  );

  const handleSetSchedule = useCallback(
    (id: string, schedule: TaskSchedule) => {
      setAllTasks((prev) => prev.map((task) => (task.id === id ? applySchedule(task, schedule) : task)));
      apiUpdateTask(id, withTimeZones(schedule))
        .then((updated) =>
          setAllTasks((prev) => prev.map((task) => (task.id === id ? { ...task, ...apiToTask(updated) } : task))),
        )
        .catch(() => refreshDaily());
    },
    [refreshDaily, setAllTasks],
  );

  const handleDelete = useCallback(
    (id: string) => {
      const all = sectionsRef.current.flatMap((s) => s.tasks);
      if (!confirmTaskDelete(all.find((task) => task.id === id), all, t)) return;
      setEditingId(undefined);
      void runOptimistic({
        state: all,
        apply: (tasks) => tasks.filter((task) => task.id !== id),
        call: () => id.startsWith('temp-') ? Promise.resolve() : apiDeleteTask(id),
        onApply: (tasks) => setAllTasks(() => tasks),
        onRevert: setAllTasks,
      }).catch(() => refreshDaily());
    },
    [refreshDaily, setAllTasks, t],
  );

  const handleConvertType = useCallback(
    (id: string, type: 'task' | 'note' | 'event') => {
      updateSections((prev) => patchDailyTask(prev, id, { type }));
      if (!id.startsWith('temp-')) {
        apiUpdateTask(id, { type }).catch(() => refreshDaily());
      }
    },
    [refreshDaily, updateSections],
  );

  const handleIndent: TaskIndentHandler = useCallback(
    (id, dir, visibleTasks, scope, completedLast) => {
      const move = resolveTaskIndent(visibleTasks, id, dir, scope, completedLast);
      if (!move) return;
      setIndentError(false);
      persistTaskIndent(
        id,
        move,
        sectionsRef.current.flatMap((section) => section.tasks),
        setAllTasks,
        refreshDaily,
        () => {
          setIndentError(true);
          refreshDaily();
        },
      );
    },
    [refreshDaily, setAllTasks],
  );

  return {
    editingId,
    setSelectedId,
    indentError,
    setIndentError,
    ...createActions,
    handleToggle,
    handleStartEdit,
    handleEditCommit,
    handleEditCancel,
    handleSetSchedule,
    handleDelete,
    handleConvertType,
    handleIndent,
  };
}
