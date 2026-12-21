import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchCollections, apiMoveTask, apiMoveTaskToCollection } from '../api/client';
import { movedToCollection } from '../utils/dailySections';
import type { Task } from '../types/task';

interface Options {
  menuOpen: boolean;
  allTasks: Task[];
  setAllTasks: (updater: (prev: Task[]) => Task[]) => void;
  refreshDaily: () => void;
}

/** Context-menu actions that move a Daily task to another collection or status. */
export function useDailyMoveActions({ menuOpen, allTasks, setAllTasks, refreshDaily }: Options) {
  const qc = useQueryClient();
  // Only the move submenu lists collections; rows name their own.
  const { data: collections = [] } = useQuery({
    queryKey: ['collections'],
    queryFn: fetchCollections,
    enabled: menuOpen,
  });

  const handleAssignCollection = useCallback(
    (taskId: string, collectionId: string) => {
      const [target, task] = [collections.find((c) => c.id === collectionId), allTasks.find((t) => t.id === taskId)];
      if (!target || !task || task.collectionId === collectionId) return;
      setAllTasks((prev) => prev.map((t) => (t.id === taskId ? movedToCollection(t, target) : t)));
      void apiMoveTaskToCollection(task, collectionId).then(refreshDaily, refreshDaily); // refetch: subtasks move too
    },
    [allTasks, collections, refreshDaily, setAllTasks],
  );

  const handleMoveStatus = useCallback(
    (task: Task, statusId: string | null) => {
      if (!task.collectionId || task.parentTaskId) return;
      apiMoveTask(task.id, {
        parentTaskId: null,
        collectionId: task.collectionId,
        statusId,
        scope: { kind: 'status', collectionId: task.collectionId, statusId },
        position: Number.MAX_SAFE_INTEGER,
      })
        .then(() => {
          refreshDaily();
          qc.invalidateQueries({ queryKey: ['collection', task.collectionId] });
        })
        .catch(() => refreshDaily());
    },
    [qc, refreshDaily],
  );

  return { collections, handleAssignCollection, handleMoveStatus };
}
