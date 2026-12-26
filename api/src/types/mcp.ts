import type { RequestActor } from "./activity.js";
import type { ApiTokenScope } from "./apiToken.js";
import type { RecurrenceRule } from "./recurrence.js";

export interface McpAuthContext {
  userId: string;
  scopes: ApiTokenScope[];
  /** Injectable clock so tests can pin "today". */
  now: () => Date;
  /** Optional explicit actor when invoked outside an Express request context. */
  actor?: RequestActor;
}

/** The subset of a task row the MCP formatter reads; every view service returns at least this. */
export interface McpTaskLike {
  id: string;
  title: string;
  collectionId?: string | null;
  priority?: number | null;
  dueDate?: string | Date | null;
  dueTime?: string | null;
  deadlineDate?: string | Date | null;
  isCompleted?: boolean;
  recurrenceRule?: unknown;
  type?: string | null;
  labels?: Array<{ name: string }>;
  labelNames?: string[];
  fields?: Array<{ name: string; value: string }>;
  collectionName?: string;
  statusName?: string | null;
  sectionName?: string;
}

export interface TaskPlacement {
  sectionName: string | null;
  statusName: string | null;
}

export interface McpTaskGroup {
  heading?: string;
  tasks: McpTaskLike[];
  /** Shown when the group has no tasks; without it an empty group is omitted. */
  empty?: string;
}

/** Custom field name (or id) to its value; null clears it. */
type McpFieldValue = string | { value: string; url?: string | null };
type McpFieldValues = McpFieldValue | McpFieldValue[];
/** A value or a list replaces what the field has, `add` keeps it, and null clears it. */
export type McpCustomFieldArgs = Record<string, McpFieldValues | { add: McpFieldValues } | null>;

/** The task fields an agent can edit, as tool arguments. */
export interface McpTaskFields {
  title?: string;
  notes?: string | null;
  due?: string | null;
  from_completion?: boolean;
  until?: string;
  deadline?: string | null;
  priority?: number;
  labels?: string[];
  fields?: McpCustomFieldArgs;
  type?: "task" | "note" | "event";
  duration_minutes?: number | null;
}

export interface McpImportItem {
  source_path: string;
  title: string;
  plan: string;
  task?: string;
  parent_task_id?: string;
  due?: string;
  section?: string;
  status?: string;
  completed?: boolean;
  checklists?: "tasks" | "text";
}

export interface McpTaskPlace {
  collection?: string;
  section?: string | null;
  parent?: string | null;
  position?: number;
}

export interface ResolvedDue {
  dueDate: string;
  dueTime: string | null;
  recurrenceRule: RecurrenceRule | null;
}

export interface NamedRef {
  id: string;
  name: string;
}
