import type { ApiCollection, ApiStatus, LabelSummary } from './api';
import type { ApiScheduleFields, Task, TaskSchedule } from './task';

/** What the pickers read of a task, whether it comes from a list row or from the open details. */
export interface EditableTask extends ApiScheduleFields {
  id: string;
  type: Task['type'];
  priority: number;
  isCompleted: boolean;
  parentTaskId?: string | null;
  collectionId?: string | null;
  statusId?: string | null;
  dueDate?: string | null;
}

/** One change of one property. */
export type TaskEdit =
  | { kind: 'priority'; priority: number }
  | { kind: 'type'; type: Task['type'] }
  | { kind: 'schedule'; schedule: TaskSchedule }
  | { kind: 'label'; label: LabelSummary; on: boolean }
  | { kind: 'collection'; collection: Pick<ApiCollection, 'id' | 'name' | 'color' | 'isInbox'> }
  /** `completes` when the status is the completion status of its collection. */
  | { kind: 'status'; status: Pick<ApiStatus, 'id' | 'collectionId' | 'name' | 'color'>; completes: boolean };

export type EditTask = (task: EditableTask, edit: TaskEdit) => void;

export type TaskRowsSetter = (updater: (rows: Task[]) => Task[]) => void;

export interface CollectionStatuses {
  statuses: ApiStatus[];
  completionStatusId: string | null;
}
