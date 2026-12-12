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
  collectionName?: string;
  statusName?: string | null;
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
