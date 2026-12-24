import { AppError } from "../utils/AppError.js";
import { findLeafProgress } from "../repositories/taskDetailRepository.js";
import { pageColumns } from "./columnPage.js";
import type { BoardOrder, BoardPageTask, ColumnGroupBy, ColumnRequest, LeafProgress } from "../types/columnPage.js";

// Column ids are the client's own: see buildColumnId and slotTaskIntoColumn in app/src/utils.
const LIMIT_ENTRY = /^((?:status|section|priority|day):[A-Za-z0-9-]{1,64}|migrate)=(\d{1,5})$/;

function invalid(field: string, message: string): AppError {
  return new AppError({
    code: "VALIDATION_ERROR",
    message: "Validation failed",
    statusCode: 400,
    details: [{ field, message }],
  });
}

export function parseColumnRequest(
  query: { columns?: unknown; limits?: unknown },
  allowed: readonly ColumnGroupBy[],
): ColumnRequest | undefined {
  const { columns, limits } = query;
  if (columns === undefined && limits === undefined) return undefined;
  const groupBy = allowed.find((value) => value === columns);
  if (!groupBy) throw invalid("columns", `columns must be one of: ${allowed.join(", ")}`);
  if (limits !== undefined && typeof limits !== "string") throw invalid("limits", "limits must be one string");

  const parsed = (limits ? limits.split(",") : []).map((entry): [string, number] => {
    const match = LIMIT_ENTRY.exec(entry);
    if (!match) throw invalid("limits", "limits must look like <columnId>=<count>");
    return [match[1], Number(match[2])];
  });
  return { groupBy, limits: Object.fromEntries(parsed) };
}

const time = (value: unknown) => new Date(value as string | Date).getTime();

/** pg hands DATE columns back as JS Dates; column ids use the plain string. */
export const isoDay = (value: unknown): string =>
  value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);

/** Inbox and Collection columns, in the order `buildColumns` renders them. */
export function pageBoardTasks<T extends BoardPageTask>(
  tasks: T[],
  request: ColumnRequest,
  boardOrder: BoardOrder,
) {
  const { groupBy, limits } = request;
  const positions = groupBy === "status" || groupBy === "priority" ? boardOrder[groupBy] : {};
  const position = (task: T) => positions[task.id] ?? task.orderValue;
  return pageColumns(tasks, {
    limits,
    compare: (a, b) => position(a) - position(b) || time(a.createdAt) - time(b.createdAt),
    keyOf: (task) => {
      if (groupBy === "section") return `section:${task.sectionId ?? "none"}`;
      if (groupBy === "priority") return `priority:${task.priority}`;
      // A status-less card passes through so the client can still seed statuses.
      return task.statusId ? `status:${task.statusId}` : null;
    },
  });
}

/** Paging needs every position; the client only reads those of the cards it received. */
export function boardOrderOf(tasks: { id: string }[], boardOrder: BoardOrder): BoardOrder {
  const pick = (positions: Record<string, number>) =>
    Object.fromEntries(tasks.filter(({ id }) => id in positions).map(({ id }) => [id, positions[id]]));
  return { status: pick(boardOrder.status), priority: pick(boardOrder.priority) };
}

/** Daily columns: one per day from today on, and Migrate for everything overdue, newest date first. */
export function pageDailyTasks<T extends BoardPageTask>(tasks: T[], request: ColumnRequest, today: string) {
  return pageColumns(tasks, {
    limits: request.limits,
    compare: (a, b) =>
      isoDay(b.dueDate).localeCompare(isoDay(a.dueDate)) ||
      a.orderValue - b.orderValue ||
      time(a.createdAt) - time(b.createdAt),
    keyOf: (task) => {
      const day = isoDay(task.dueDate);
      if (day >= today) return `day:${day}`;
      // Migrate hides completed cards, so they neither count nor take a slot.
      return task.isCompleted ? null : "migrate";
    },
  });
}

/** Board rows carry their leaf progress, so a card can show its bar without its subtree. */
export async function withLeafProgress<T extends { id: string }>(rows: T[]): Promise<Array<T & { progress: LeafProgress }>> {
  const progress = await findLeafProgress(rows.map((row) => row.id));
  return rows.map((row) => ({ ...row, progress: progress.get(row.id) ?? { done: 0, total: 0 } }));
}
