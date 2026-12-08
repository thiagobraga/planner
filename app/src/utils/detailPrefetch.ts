import { fetchTaskDetail, fetchTaskDocument } from '../api/client';
import { documentQueryKey, taskDetailQueryKey } from '../api/detailKeys';
import { queryClient } from '../api/queryClient';

// Shared by the lazy() wrappers and the warm-up, so a chunk is requested once
// and a click that arrives mid-download reuses the same promise.
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  return () => {
    pending ??= load().catch((err) => {
      pending = null;
      throw err;
    });
    return pending;
  };
}

export const loadTaskDetailPanel = once(() => import('../components/detail/TaskDetailPanel'));
export const loadDocumentEditor = once(() => import('../components/detail/DocumentEditor'));

/** Starts the panel chunk, the editor chunk and both fetches in parallel, ahead of the panel mounting. */
export function warmTaskDetail(taskId: string): void {
  void loadTaskDetailPanel().catch(() => {});
  void loadDocumentEditor().catch(() => {});
  void queryClient
    .prefetchQuery({ queryKey: taskDetailQueryKey(taskId), queryFn: () => fetchTaskDetail(taskId) })
    .catch(() => {});
  void queryClient
    .prefetchQuery({ queryKey: documentQueryKey(taskId), queryFn: () => fetchTaskDocument(taskId) })
    .catch(() => {});
}
