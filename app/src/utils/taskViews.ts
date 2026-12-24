import type { QueryClient } from '@tanstack/react-query';

/** Refetch every view that shows tasks: lists skip this tab's own sync echo, so a change made in the panel must refresh them too. */
export function refreshTaskViews(qc: QueryClient): Promise<unknown> {
  return Promise.all(
    [['task-detail'], ['collection'], ['inbox'], ['daily']].map((queryKey) => qc.invalidateQueries({ queryKey })),
  );
}
