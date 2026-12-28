import type { QueryClient } from '@tanstack/react-query';

export const TASK_VIEW_KEYS = [['task-detail'], ['collection'], ['inbox'], ['daily']] as const;

/** Refetch every view that shows tasks: lists skip this tab's own sync echo, so a change made in the panel must refresh them too. */
export function refreshTaskViews(qc: QueryClient): Promise<unknown> {
  return Promise.all(
    TASK_VIEW_KEYS.map((queryKey) => qc.invalidateQueries({ queryKey })),
  );
}
