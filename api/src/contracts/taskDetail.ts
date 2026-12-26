// Shared wire contract. api/src/contracts and app/src/contracts must stay
// byte-identical (infra/scripts/ci/check-contracts.sh): types only, no imports.

/** One entry as the detail panel reads it; the full task row carries more fields. */
export interface TaskDetailItem {
  id: string;
  parentTaskId: string | null;
  collectionId: string;
  sectionId: string | null;
  title: string;
  type: 'task' | 'note' | 'event';
  isCompleted: boolean;
  statusId: string | null;
  priority: number;
  dueDate: string | null;
  deadlineDate: string | null;
  orderValue: number;
  depth: number;
}

/** Mirrors the stored recurrence rule; 0=Sun ... 6=Sat in `weekdays`. */
export interface TaskDetailRecurrence {
  type: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval: number;
  weekdays?: number[];
  dayOfMonth?: number;
  month?: number;
  fromCompletion?: boolean;
  until?: string;
}

export interface TaskDetailLabel {
  id: string;
  name: string;
  color: string;
}

/** Same shape as `TaskFieldValue` in customField.ts, repeated because contracts import nothing. */
export interface TaskDetailField {
  id: string;
  fieldId: string;
  userId: string | null;
  collectionId: string | null;
  name: string;
  icon: string;
  color: string | null;
  value: string;
  url: string | null;
  href: string | null;
  display: string;
}

/** The open task: an entry plus what its chips show, which subtasks leave out. */
export interface TaskDetailTask extends TaskDetailItem {
  /** HH:MM wall-clock times; `endTime` is derived from the duration. */
  dueTime: string | null;
  endTime: string | null;
  durationMinutes: number | null;
  deadlineTime: string | null;
  recurrenceRule: TaskDetailRecurrence | null;
  labels: TaskDetailLabel[];
  fields: TaskDetailField[];
}

/** Collection chip for the task in the detail panel. */
export interface TaskDetailCollection {
  id: string;
  name: string;
  color: string;
}

export interface TaskDetailSection {
  id: string;
  name: string;
}

/** Status badge for the task in the detail panel. */
export interface TaskDetailStatus {
  id: string;
  name: string;
  color: string;
}

/** An agent's active claim on a task; the credential id stays server side. */
export interface TaskDetailClaim {
  label: string;
  actorType: 'token' | 'oauth' | 'session';
  claimedAt: string;
  expiresAt: string;
}

/** GET /tasks/:id: the entry, its ancestors root first, and every descendant in order. */
export interface TaskDetailDto {
  task: TaskDetailTask;
  collection: TaskDetailCollection;
  section: TaskDetailSection | null;
  status: TaskDetailStatus | null;
  ancestors: Array<{ id: string; title: string }>;
  descendants: TaskDetailItem[];
  claim: TaskDetailClaim | null;
}
