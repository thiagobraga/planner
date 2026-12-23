import type { ApiCollection } from '../types/api';
import type { NaturalInputSubmission } from '../types/naturalInput';
import { collectionNameKey } from '../utils/collectionName';
import { apiCreateCollection, fetchCollections, PALETTE_COLORS } from './collections';
import { queryClient } from './queryClient';
import { shareCalls } from './shareCalls';
import { ApiError } from './transport';

const COLLECTIONS = { queryKey: ['collections'], queryFn: fetchCollections };

function findByName(collections: ApiCollection[], typedName: string): ApiCollection | undefined {
  const key = collectionNameKey(typedName);
  return collections.find(({ name, isArchived }) => !isArchived && collectionNameKey(name) === key);
}

const findOrCreate = shareCalls(async (typedName: string): Promise<ApiCollection> => {
  const known = await queryClient.ensureQueryData(COLLECTIONS);
  const existing = findByName(known, typedName);
  if (existing) return existing;

  try {
    const color = PALETTE_COLORS[known.length % PALETTE_COLORS.length];
    const created = await apiCreateCollection({ name: typedName, color, parentId: null });
    queryClient.setQueryData<ApiCollection[]>(COLLECTIONS.queryKey, (current = known) => [...current, created]);
    return created;
  } catch (err) {
    // A taken name is a 400: the list was stale.
    if (!(err instanceof ApiError) || err.status !== 400) throw err;
    const taken = findByName(await queryClient.fetchQuery({ ...COLLECTIONS, staleTime: 0 }), typedName);
    if (!taken) throw err;
    return taken;
  }
}, collectionNameKey);

/** Id of the typed collection, once it is created if it is new. */
export async function typedCollectionId({
  collectionId,
  newCollectionName,
}: Pick<NaturalInputSubmission, 'collectionId' | 'newCollectionName'>): Promise<string | undefined> {
  return newCollectionName ? (await findOrCreate(newCollectionName)).id : collectionId;
}
