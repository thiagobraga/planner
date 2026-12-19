import type { Task } from './task';
import type { TaskOrderScope } from './drag';
import type { TaskMoveInput } from './api';

export interface TaskIndentMove {
  input: TaskMoveInput;
  tasks: Task[];
}

export type TaskIndentHandler = (
  id: string,
  direction: 1 | -1,
  visibleTasks: Task[],
  scope: TaskOrderScope,
  completedLast?: boolean,
) => void;

export type TaskListContextMenuHandler = (
  id: string,
  position: { x: number; y: number },
  visibleTasks?: Task[],
  scope?: TaskOrderScope,
  completedLast?: boolean,
) => void;

export interface TaskIndentMenuContext {
  taskId: string;
  position: { x: number; y: number };
  /** Absent for Kanban cards and calendar entries, which have no indent tree. */
  visibleTasks?: Task[];
  scope?: TaskOrderScope;
  /** The list showed completed tasks last when the menu opened. */
  completedLast?: boolean;
}
