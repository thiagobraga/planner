import { useCallback, useEffect, useRef } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchDaily } from '../api/client';
import type { ColumnQuery } from '../types/columns';

const INVALIDATE_DEBOUNCE_MS = 150;

/**
 * Every Daily view reads one range through this hook; only the range differs.
 * `refresh` invalidates every cached range once per burst, so a flurry of sync
 * events costs one request instead of one each.
 */
export function useDailyTasks(from: string, to: string, columns?: ColumnQuery) {
  const qc = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const query = useQuery({
    queryKey: ['daily', from, to, ...(columns ? [columns] : [])],
    queryFn: () => fetchDaily(from, to, columns),
    // Moving to another week keeps the old one on screen until the new range lands.
    placeholderData: keepPreviousData,
    // Sync events keep it fresh; a focus refetch would overwrite rows mid-edit.
    refetchOnWindowFocus: false,
    // List and board cache apart, so an edit on one leaves the other's copy old.
    staleTime: 0,
  });

  const refresh = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      qc.invalidateQueries({ queryKey: ['daily'] });
    }, INVALIDATE_DEBOUNCE_MS);
  }, [qc]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return { ...query, refresh };
}
