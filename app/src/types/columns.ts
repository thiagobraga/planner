import type { BoardGroupBy } from './drag';

export type ColumnGroupBy = BoardGroupBy | 'day';

/** What a board asks the API to cut: the grouping and the columns grown past the default. */
export interface ColumnQuery {
  groupBy: ColumnGroupBy;
  limits: Record<string, number>;
}

export interface ColumnLimits {
  /** Undefined when the page is not showing columns, so it reads everything. */
  query: ColumnQuery | undefined;
  loadMore: (columnId: string) => void;
  /** Makes room for one card that was added or dragged into a column. */
  grow: (columnId: string) => void;
}
