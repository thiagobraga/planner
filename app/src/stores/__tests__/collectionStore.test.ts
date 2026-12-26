import { describe, it, expect } from 'vitest';
import { buildCollectionTree } from '../collectionStore';
import type { ApiCollection } from '../../types/api';

function makeCollection(overrides: Partial<ApiCollection> & { id: string }): ApiCollection {
  return {
    userId: 'user-1',
    parentId: null,
    name: 'Test',
    color: '#65788a',
    isInbox: false,
    isArchived: false,
    orderValue: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('buildCollectionTree', () => {
  it('sorts children by orderValue then name', () => {
    const collections: ApiCollection[] = [
      makeCollection({ id: '1', orderValue: 1 }),
      makeCollection({ id: 'a', name: 'A', orderValue: 1, parentId: '1' }),
      makeCollection({ id: 'b', name: 'B', orderValue: 0, parentId: '1' }),
    ];
    const tree = buildCollectionTree(collections);
    expect(tree[0].children[0].id).toBe('b');
    expect(tree[0].children[1].id).toBe('a');
  });

  it('leaves archived collections and the inbox out', () => {
    const collections: ApiCollection[] = [
      makeCollection({ id: '1', name: 'Active' }),
      makeCollection({ id: '2', name: 'Archived', isArchived: true }),
      makeCollection({ id: '3', name: 'Inbox', isInbox: true }),
    ];
    expect(buildCollectionTree(collections).map((c) => c.id)).toEqual(['1']);
  });
});
