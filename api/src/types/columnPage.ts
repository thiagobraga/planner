export type ColumnGroupBy = "status" | "section" | "priority" | "day";

export interface ColumnRequest {
  groupBy: ColumnGroupBy;
  limits: Record<string, number>;
}

/** The task fields the column keys and card order read. */
export interface BoardPageTask extends ColumnPageRow {
  orderValue: number;
  createdAt: unknown;
  dueDate: unknown;
  statusId: string | null;
  sectionId: string | null;
  priority: number;
  isCompleted: boolean;
}

export interface ColumnPageRow {
  id: string;
  parentTaskId: string | null;
}

export interface ColumnPageOptions<T> {
  /** Column of a top-level row, or null when it belongs to no column. */
  keyOf: (root: T) => string | null;
  /** Order inside a column; must match the client's card order. */
  compare: (a: T, b: T) => number;
  /** Cards to keep per column; a column not listed keeps DEFAULT_COLUMN_LIMIT. */
  limits: Record<string, number>;
}

export interface ColumnPage<T> {
  rows: T[];
  /** Top-level rows per column before slicing. */
  columnTotals: Record<string, number>;
}

/** A user's card positions by task id, one map per draggable grouping. */
export interface BoardOrder {
  status: Record<string, number>;
  priority: Record<string, number>;
}

/** Done and total leaf tasks under a board card, completed ones included. */
export interface LeafProgress {
  done: number;
  total: number;
}
