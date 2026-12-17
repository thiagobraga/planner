import type { ColumnQuery } from '../types/columns';

/** Appends the optional view params; a path with none is left exactly as it was. */
export function viewPath(path: string, options: { includeCompleted?: boolean; columns?: ColumnQuery } = {}): string {
  const params = new URLSearchParams();
  if (options.includeCompleted) params.set('include_completed', 'true');
  if (options.columns) {
    params.set('columns', options.columns.groupBy);
    const limits = Object.entries(options.columns.limits).map(([id, count]) => `${id}=${count}`);
    if (limits.length) params.set('limits', limits.join(','));
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
