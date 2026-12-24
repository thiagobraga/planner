import type { ApiStatus, ApiTask } from '../types/api';
import type {
  BoardColumn,
  BoardColumnId,
  BuildColumnsInput,
  StatusListGroup,
  StatusListTask,
} from '../types/board';
import type { BoardGroupBy } from '../types/drag';
import type { TaskPlaceDefaults } from '../types/task';

export function buildStatusListGroups<T extends StatusListTask>(
  tasks: T[],
  statuses: ApiStatus[],
  completionStatusId: string | null,
): StatusListGroup<T>[] {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const fallbackStatusId = statuses.find((status) => status.id !== completionStatusId)?.id ?? statuses[0]?.id;

  const rootStatusId = (task: T): string | undefined => {
    let current = task;
    const visited = new Set<string>();
    while (current.parentTaskId && !visited.has(current.id)) {
      visited.add(current.id);
      const parent = byId.get(current.parentTaskId);
      if (!parent) break;
      current = parent;
    }
    return current.statusId ?? fallbackStatusId;
  };

  return statuses.map((status) => ({
    id: status.id,
    title: status.name,
    color: status.color,
    tasks: tasks.filter((task) => rootStatusId(task) === status.id),
  }));
}

export function buildColumnId(groupBy: BoardGroupBy, value: string | number | null): BoardColumnId {
  if (groupBy === 'section') return `section:${value ?? 'none'}`;
  return `${groupBy}:${String(value)}` as BoardColumnId;
}

/** What a task typed into a column gets from it. */
export function columnDefaults(groupBy: BoardGroupBy, value: string | number | null): TaskPlaceDefaults {
  if (groupBy === 'status') return { statusId: value as string };
  if (groupBy === 'section') return { sectionId: value as string | null };
  return { priority: value as number };
}

export function parseColumnId(columnId: string): { groupBy: BoardGroupBy; value: string | number | null } | null {
  const separator = columnId.indexOf(':');
  if (separator < 1) return null;
  const groupBy = columnId.slice(0, separator);
  const rawValue = columnId.slice(separator + 1);
  if (groupBy === 'status' && rawValue) return { groupBy, value: rawValue };
  if (groupBy === 'section' && rawValue) return { groupBy, value: rawValue === 'none' ? null : rawValue };
  if (groupBy === 'priority' && /^[1-4]$/.test(rawValue)) return { groupBy, value: Number(rawValue) };
  return null;
}

/** Marks what each column holds back: the server's total minus the cards it sent. */
export function withHidden(columns: BoardColumn[], loaded: BoardColumn[], totals: Record<string, number> = {}): BoardColumn[] {
  const sent = new Map(loaded.map((column) => [column.id, column.tasks.length]));
  return columns.map((column) => {
    const hidden = (totals[column.id] ?? 0) - (sent.get(column.id) ?? 0);
    return hidden > 0 ? { ...column, hidden } : column;
  });
}

function sortTasks(tasks: ApiTask[], positions?: Record<string, number>) {
  return [...tasks].sort((a, b) => {
    const aOrder = positions?.[a.id] ?? a.orderValue;
    const bOrder = positions?.[b.id] ?? b.orderValue;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return (a.createdAt ?? '').localeCompare(b.createdAt ?? '');
  });
}

export function buildColumns(input: BuildColumnsInput): BoardColumn[] {
  const rootTasks = input.tasks.filter((task) => !task.parentTaskId);

  if (input.groupBy === 'status') {
    return [...input.statuses]
      .sort((a, b) => a.orderValue - b.orderValue)
      .map((status) => ({
        id: buildColumnId('status', status.id),
        value: status.id,
        title: status.name,
        color: status.color,
        isCompletionStatus: status.id === input.completionStatusId,
        tasks: sortTasks(rootTasks.filter((task) => task.statusId === status.id), input.boardOrder.status),
      }));
  }

  if (input.groupBy === 'section') {
    const definitions = [
      ...input.sections
        .map((section) => ({ id: section.id, name: section.name, orderValue: section.orderValue }))
        .sort((a, b) => a.orderValue - b.orderValue),
      { id: null, name: input.noSectionTitle },
    ];
    return definitions
      .map((section) => ({
        id: buildColumnId('section', section.id),
        value: section.id,
        title: section.name,
        tasks: sortTasks(rootTasks.filter((task) => (task.sectionId ?? null) === section.id)),
      }));
  }

  return [1, 2, 3, 4].map((priority) => ({
    id: buildColumnId('priority', priority),
    value: priority,
    title: input.priorityTitle(priority),
    tasks: sortTasks(rootTasks.filter((task) => task.priority === priority), input.boardOrder.priority),
  }));
}
