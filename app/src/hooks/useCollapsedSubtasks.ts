import { useCallback, useEffect, useRef, useState } from 'react';
import type { Task } from '../types/task';

const parentsOf = (tasks: Task[]) => new Map(tasks.map((task) => [task.id, task.parentTaskId ?? null]));

/**
 * Collapsed subtask branches of one list. A branch reopens when a task is moved
 * or added into it, so a drag, indent or new row never disappears.
 */
export function useCollapsedSubtasks(tasks: Task[]) {
  const [collapsedIds, setCollapsedIds] = useState<ReadonlySet<string>>(() => new Set());
  const previousParents = useRef(parentsOf(tasks));

  useEffect(() => {
    const parents = parentsOf(tasks);
    const before = previousParents.current;
    previousParents.current = parents;
    const reopen = new Set<string>();
    for (const [id, parentId] of parents) {
      if (before.get(id) === parentId) continue;
      for (let ancestor = parentId; ancestor && !reopen.has(ancestor); ancestor = parents.get(ancestor) ?? null) {
        reopen.add(ancestor);
      }
    }
    if (reopen.size === 0) return;
    setCollapsedIds((previous) => {
      const next = new Set([...previous].filter((id) => !reopen.has(id)));
      return next.size === previous.size ? previous : next;
    });
  }, [tasks]);

  const toggleSubtasks = useCallback((id: string) => {
    setCollapsedIds((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  return { collapsedIds, toggleSubtasks };
}
