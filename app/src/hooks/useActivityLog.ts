import { useEffect } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { fetchActivity } from '../api/client';
import type { ActivityQuery } from '../types/activity';
import { getSocket } from '../utils/socket';

const REFRESH_DELAY_MS = 300;

/**
 * The activity log, kept current. It listens to the socket itself because
 * useSync drops the events of this tab's own changes, which belong here too.
 */
export function useActivityLog(query: ActivityQuery) {
  const qc = useQueryClient();

  useEffect(() => {
    const socket = getSocket();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void qc.invalidateQueries({ queryKey: ['activity'] }), REFRESH_DELAY_MS);
    };
    socket.on('sync', refresh);
    return () => {
      clearTimeout(timer);
      socket.off('sync', refresh);
    };
  }, [qc]);

  return useInfiniteQuery({
    queryKey: ['activity', query],
    queryFn: ({ pageParam }) => fetchActivity({ ...query, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    refetchOnMount: 'always',
  });
}
