import { useQuery } from '@tanstack/react-query';
import { ApiError, fetchTaskDetail } from '../api/client';
import { taskDetailQueryKey } from '../api/detailKeys';

export function useTaskDetailQuery(taskId: string, options: { refetchOnMount?: 'always' } = {}) {
  return useQuery({
    queryKey: taskDetailQueryKey(taskId),
    queryFn: () => fetchTaskDetail(taskId),
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 1,
    ...options,
  });
}
