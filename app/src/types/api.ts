import type { BackgroundPreference } from './theme';
import type { NavStyle } from './navigation';
import type { RecurrenceRule } from './task';
import type { DailyViewSettings, InboxGroupBy, ViewLayout, ViewStyle } from './view';
import type { BoardGroupBy, TaskOrderScope } from './drag';
import type { LeafProgress } from './detail';
import type { TaskFieldValue } from '../contracts/customField';

export interface ValidationDetail {
  field: string;
  message: string;
}

export type UserRole = 'user' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string | null;
  role: UserRole;
}

export interface ApiTask {
  id: string;
  title: string;
  description?: string;
  priority: number;
  collectionId: string;
  sectionId?: string;
  parentTaskId?: string;
  dueDate?: string;
  dueTime?: string | null;
  endTime?: string | null;
  deadlineDate?: string | null;
  deadlineTime?: string | null;
  durationMinutes?: number | null;
  recurrenceRule?: RecurrenceRule | null;
  isCompleted: boolean;
  orderValue: number;
  depth: number;
  type: 'task' | 'note' | 'event';
  createdAt?: string;
  completedAt?: string | null;
  statusId?: string | null;
  labels?: LabelSummary[];
  fields?: TaskFieldValue[];
  /** Board requests (`columns=`) only: done and total leaf tasks below the card, counted by the API. */
  progress?: LeafProgress;
  /** Joined by the Daily view only; create, update and sync payloads leave them out. */
  collectionName?: string;
  collectionColor?: string;
  collectionIsInbox?: boolean;
  sectionName?: string;
}

export interface LabelSummary {
  id: string;
  name: string;
  color: string;
}

export interface ApiStatus {
  id: string;
  collectionId: string;
  name: string;
  color: string;
  orderValue: number;
  nextStatusMode: 'default' | 'custom' | 'disabled';
  nextStatusId: string | null;
  acceptStatusId: string | null;
  rejectStatusId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BoardViewSettings {
  layout?: ViewLayout;
  style?: ViewStyle;
  groupBy?: BoardGroupBy | InboxGroupBy;
}

export type BoardViewModes = Record<string, BoardViewSettings>;
export type DateDisplayFormat = 'numeric' | 'text';

export interface Preferences {
  userId: string;
  locale: 'en' | 'pt-BR';
  timeZone: string;
  weekStart: 'sunday' | 'monday';
  theme: 'light' | 'dark' | 'system';
  notificationsEnabled: boolean;
  font: 'lora' | 'playpen' | 'hubballi';
  showDots: boolean;
  background: BackgroundPreference;
  smallCaps: boolean;
  hideCompletedTasks: boolean;
  showNotes: boolean;
  showCheckboxes?: boolean;
  navStyle?: NavStyle;
  agentChangeNotices?: boolean;
  collapsedCollectionIds: string[];
  boardViewModes: BoardViewModes;
  dailyView?: DailyViewSettings;
  fullWidth?: boolean;
  alignTaskItemsRight?: boolean;
  moveCompletedToEnd?: boolean;
  dateFormat?: string;
  dateDisplayFormat?: DateDisplayFormat;
}

export interface TaskMoveInput {
  /** New parent, or null to place at the top level. */
  parentTaskId: string | null;
  /** Omit to keep the task's current collection. */
  collectionId?: string;
  /** ISO YYYY-MM-DD; null clears the date. Omit to keep the current one. */
  dueDate?: string | null;
  /** Omit to keep the task's current section. */
  sectionId?: string | null;
  statusId?: string | null;
  priority?: number;
  /** The list the task lands in. */
  scope: TaskOrderScope;
  /** Zero-based index within that scope. Clamped server-side. */
  position: number;
  /**
   * The sibling the task lands directly below, null for the top. The server
   * prefers it over `position`, which drifts when a sibling is hidden here.
   */
  afterTaskId?: string | null;
}

/** The trimmed per-task fields `moveTask` reports back - not a full task row. */
export interface MovedTaskSummary {
  id: string;
  parentTaskId: string | null;
  collectionId: string;
  dueDate: string | null;
  orderValue: number;
  depth: number;
  statusId: string | null;
  priority: number;
  isCompleted: boolean;
}

export interface TaskMoveResponse {
  /** The dragged task and every descendant, with updated depth/collection/date. */
  moved: MovedTaskSummary[];
  /** Rows in the target scope whose order value was written - the moved task itself, plus any sibling touched by a collision fallback. Source-scope siblings are never reported. */
  reordered: MovedTaskSummary[];
}

export interface ReorganizeMove {
  taskId: string;
  dueDate: string;
}

export interface ApiCollection {
  id: string;
  userId: string;
  parentId: string | null;
  name: string;
  color: string;
  isInbox: boolean;
  isArchived: boolean;
  orderValue: number;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionView {
  collection: { id: string; name: string; color: string; isInbox: boolean };
  tasks: ApiTask[];
  collectionId: string;
  sections: ApiSection[];
  statuses: ApiStatus[];
  completionStatusId: string | null;
  boardOrder: BoardOrder;
  /** Cards per column before the limit; present only when columns were requested. */
  columnTotals?: Record<string, number>;
}

export interface BoardOrder {
  status: Record<string, number>;
  priority: Record<string, number>;
}

export interface ApiSection {
  id: string;
  name: string;
  collectionId: string;
  orderValue: number;
}

export interface ApiHabit {
  id: string;
  name: string;
  // Sub-habits are one level deep: a habit with a parentId has no children of its own.
  parentId: string | null;
  // Sub-habits inherit their parent's group, so their own groupId is always null.
  groupId: string | null;
  orderValue: number;
  createdAt?: string;
  completions: string[]; // ISO dates (YYYY-MM-DD)
}

export interface ApiHabitGroup {
  id: string;
  name: string;
  icon: string | null;
  orderValue: number;
}

export interface HabitsResponse {
  habits: ApiHabit[];
  groups: ApiHabitGroup[];
}

export interface HabitMoveInput {
  /**
   * New parent, or null to sit as a root. A habit that has children cannot take
   * a parent - the hierarchy is only one level deep.
   */
  parentId: string | null;
  /**
   * New group, or null for ungrouped. Must be null when `parentId` is set: a
   * sub-habit inherits its parent's group.
   */
  groupId: string | null;
  /** Zero-based index among the habits sharing the target parent/group scope. */
  position: number;
}

export interface HabitMoveResponse {
  /** The moved habit plus any children carried along with it. */
  moved: ApiHabit[];
  /** Every other habit whose parent, group or order value changed. */
  reordered: ApiHabit[];
}

export interface HabitGroupMoveInput {
  /** Zero-based index among the user's groups. */
  position: number;
}

export interface HabitGroupMoveResponse {
  /** Every group whose order value changed, including the moved one. */
  reordered: ApiHabitGroup[];
}

export interface AdminUser {
  id: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  createdAt: string;
  disabledAt: string | null;
  lastSeenAt: string | null;
  activeSessions: number;
}

export interface AdminUserList {
  users: AdminUser[];
  nextCursor: string | null;
}

export interface AdminCounts {
  users: number;
  activeUsers: number;
  disabledUsers: number;
  admins: number;
  tasks: number;
  completedTasks: number;
  collections: number;
  habits: number;
}

export interface AdminHealth {
  database: {
    status: 'up' | 'down';
    totalConnections: number;
    idleConnections: number;
    waitingRequests: number;
  };
  redis: { status: 'up' | 'down' };
  process: {
    uptimeSeconds: number;
    memoryRssBytes: number;
    nodeVersion: string;
  };
}

export interface AdminAuthStats {
  activeSessions: number;
  sessionsLastDay: number;
  usersOnlineLastHour: number;
  throttledAccounts: number;
  throttledIps: number;
  failedLoginAttempts: number;
}
