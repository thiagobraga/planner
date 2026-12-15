import { useCallback, useMemo, useState } from 'react';
import type { ColumnGroupBy, ColumnLimits } from '../types/columns';

/** Matches the API's default, so an untouched column needs no entry. */
export const COLUMN_PAGE_SIZE = 10;

const NO_LIMITS: Record<string, number> = {};

/** Cards asked for per column. Held in memory only; another board starts over. */
export function useColumnLimits(boardKey: string, groupBy: ColumnGroupBy | null): ColumnLimits {
  const [state, setState] = useState({ boardKey, limits: NO_LIMITS });
  if (state.boardKey !== boardKey) setState({ boardKey, limits: NO_LIMITS });
  const limits = state.boardKey === boardKey ? state.limits : NO_LIMITS;

  const add = useCallback((columnId: string, count: number) => {
    setState((current) => ({
      ...current,
      limits: { ...current.limits, [columnId]: (current.limits[columnId] ?? COLUMN_PAGE_SIZE) + count },
    }));
  }, []);
  const loadMore = useCallback((columnId: string) => add(columnId, COLUMN_PAGE_SIZE), [add]);
  const grow = useCallback((columnId: string) => add(columnId, 1), [add]);
  const query = useMemo(() => (groupBy ? { groupBy, limits } : undefined), [groupBy, limits]);

  return useMemo(() => ({ query, loadMore, grow }), [query, loadMore, grow]);
}
