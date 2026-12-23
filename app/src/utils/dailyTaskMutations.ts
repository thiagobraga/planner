import type { DaySection } from '../types/daily';
import type { Task } from '../types/task';

let tempCounter = 0;
export function nextDailyTempId(): string {
  return `temp-daily-${++tempCounter}`;
}

export function calculateMidpointOrder(tasks: Task[], index: number, type: 'above' | 'below'): number {
  const current = tasks[index].orderValue;
  if (type === 'below') {
    const next = index < tasks.length - 1 ? tasks[index + 1].orderValue : current + 2000;
    return Math.floor((current + next) / 2);
  }
  const prev = index > 0 ? tasks[index - 1].orderValue : current - 2000;
  return Math.floor((prev + current) / 2);
}

export function removeDailyTask(sections: DaySection[], taskId: string): DaySection[] {
  return sections.map((s) => ({ ...s, tasks: s.tasks.filter((t) => t.id !== taskId) }));
}

export function patchDailyTask(
  sections: DaySection[],
  taskId: string,
  patch: Partial<Task>,
): DaySection[] {
  return sections.map((s) => ({
    ...s,
    tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)),
  }));
}

export function replaceTempRowWithCreated(
  sections: DaySection[],
  tempId: string,
  createdTask: Task,
): DaySection[] {
  return sections.map((s) => ({
    ...s,
    tasks: s.tasks
      .filter((t) => t.id !== createdTask.id || t.id === tempId)
      .map((t) => (t.id === tempId ? createdTask : t)),
  }));
}

export function insertAdjacentDailyRow(
  sections: DaySection[],
  anchorId: string,
  direction: 'above' | 'below',
  tid: string,
): DaySection[] {
  return sections.map((s) => {
    const idx = s.tasks.findIndex((t) => t.id === anchorId);
    if (idx === -1) return s;
    const computedOrderValue = calculateMidpointOrder(s.tasks, idx, direction);
    const next = [...s.tasks];
    const insertIndex = direction === 'below' ? idx + 1 : idx;
    next.splice(insertIndex, 0, {
      id: tid,
      title: '',
      // The sections are rebuilt from the dates.
      dueDate: s.key,
      priority: 4,
      isCompleted: false,
      orderValue: computedOrderValue,
      indent: s.tasks[idx]?.indent,
      type: 'task',
    });
    return { ...s, tasks: next };
  });
}
