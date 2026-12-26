import { useQuery } from '@tanstack/react-query';
import { fetchCollectionView } from '../api/client';
import type { CollectionStatuses } from '../types/taskEdit';

/** The statuses of a collection. A caller that already has them passes them as `known`, and nothing is loaded. */
export function useCollectionStatuses(collectionId: string | null | undefined, known?: CollectionStatuses) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['collection', collectionId],
    // The page can watch the same query, so this must be able to load it even when it is not enabled here.
    queryFn: () => fetchCollectionView(collectionId ?? ''),
    enabled: Boolean(collectionId) && !known,
  });
  const { statuses, completionStatusId }: CollectionStatuses = known ?? data ?? { statuses: [], completionStatusId: null };
  return { statuses, completionStatusId, isLoading, isError: isError && !data };
}
