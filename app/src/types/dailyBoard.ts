import type { ApiTask } from './api';
import type { Task } from './task';
import type { TaskListCallbacks } from './task';
import type { BoardViewMode } from './board';
import type { DayColumn, WeekStart } from './utils';
import type { ColumnLimits } from './columns';
import type { NaturalInputSubmission } from './naturalInput';
import type { ApiDailyView, DaySection } from './daily';
import type { UseReorganizeReturn } from './hooks';

export interface DailyColumnsOptions {
  daily: ApiDailyView | undefined;
  from: string;
  to: string;
  /** The board is showing cut columns. */
  paged: boolean;
  limits: ColumnLimits;
  sections: DaySection[];
  setSections: (sections: DaySection[]) => void;
  toSections: (view: ApiDailyView) => DaySection[];
  todayKey: string;
  createCard: (submission: NaturalInputSubmission, dueDate?: string) => Promise<Task>;
  commitEdit: NonNullable<TaskListCallbacks['onEditCommit']>;
  refreshDaily: () => void;
  reorg: UseReorganizeReturn;
}

export interface DailyBoardColumnProps {
  column: DayColumn;
  title: string;
  isToday?: boolean;
  tasks: ApiTask[];
  allTasks: ApiTask[];
  onToggle?: (taskId: string, completed: boolean) => void;
  onCreate: (submission: NaturalInputSubmission, dueDate?: string) => Promise<void>;
  onOrganize?: () => void;
  /** Cards in this column including the ones not sent. */
  total?: number;
  onLoadMore?: (columnId: string) => void;
  presentation?: Exclude<BoardViewMode, 'list'>;
  taskListProps?: TaskListCallbacks & {
    editingId?: string;
    activeDragId?: string | null;
    renderBadge?: (task: Task) => ReactNode;
  };
}

export interface WeekSelectorProps {
  weekAnchor: Date;
  today: Date;
  weekStart: WeekStart;
  onWeekChange: (date: Date) => void;
  /** Overrides the default jump to the week of `today`. */
  onToday?: () => void;
  /** Starts with the calendar open; used by the styleguide to show the grid. */
  defaultOpen?: boolean;
}

export interface DailyWeekBoardProps {
  tasks: Task[];
  /** First and last day shown, one column each (YYYY-MM-DD). */
  from: string;
  to: string;
  todayKey: string;
  dateFormat: string;
  onToggle?: (taskId: string, completed: boolean) => void;
  onCreate: DailyBoardColumnProps['onCreate'];
  onOrganize?: DailyBoardColumnProps['onOrganize'];
  columnTotals?: Record<string, number>;
  onLoadMore?: DailyBoardColumnProps['onLoadMore'];
  presentation?: DailyBoardColumnProps['presentation'];
  taskListProps?: DailyBoardColumnProps['taskListProps'];
}
import type { ReactNode } from 'react';
