import type { ColumnPage, ColumnPageOptions, ColumnPageRow } from "../types/columnPage.js";

export const DEFAULT_COLUMN_LIMIT = 10;

/**
 * Cut each Kanban column to its first N top-level rows.
 *
 * - A top-level row has `parentTaskId === null`. Only these count.
 * - A subtask, at any depth, stays or goes with its top-level ancestor.
 * - Rows with no column (`keyOf` returns null) and subtasks whose ancestor is
 *   not in `rows` always stay and are not counted.
 * - Kept rows keep their input order; `compare` only decides who makes the cut.
 */
export function pageColumns<T extends ColumnPageRow>(rows: T[], options: ColumnPageOptions<T>): ColumnPage<T> {
  const { keyOf, compare, limits } = options;
  const byId = new Map(rows.map((row) => [row.id, row]));

  const columns = new Map<string, T[]>();
  for (const row of rows) {
    if (row.parentTaskId !== null) continue;
    const key = keyOf(row);
    if (key === null) continue;
    const column = columns.get(key);
    if (column) column.push(row);
    else columns.set(key, [row]);
  }

  const columnTotals: Record<string, number> = {};
  const cut = new Set<string>();
  for (const [key, column] of columns) {
    columnTotals[key] = column.length;
    for (const row of column.sort(compare).slice(limits[key] ?? DEFAULT_COLUMN_LIMIT)) cut.add(row.id);
  }

  // A subtask follows its top-level ancestor; a broken chain keeps the row.
  const isCut = (row: T): boolean => {
    const seen = new Set<string>();
    let current: T | undefined = row;
    while (current && current.parentTaskId !== null && !seen.has(current.id)) {
      seen.add(current.id);
      current = byId.get(current.parentTaskId);
    }
    return current !== undefined && cut.has(current.id);
  };

  return { rows: rows.filter((row) => !isCut(row)), columnTotals };
}
