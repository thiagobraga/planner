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
