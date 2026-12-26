import type { ApiCollection } from '../types/api';
import type { FlatCollection } from '../types/collections';

const COLOR_SHADE_FAMILIES: Record<string, readonly string[]> = {
  '#c98079': ['#c98079', '#d56b64', '#cc8b85', '#d16d73'],
  '#d56b64': ['#d56b64', '#c98079', '#d16d73', '#cc8b85'],
  '#cc8b85': ['#cc8b85', '#b97a3a', '#ac918f', '#c98079'],
  '#d16d73': ['#d16d73', '#d56b64', '#d6c7b0', '#c2a29e'],
  '#65788a': ['#65788a', '#6fa0d5', '#adb9c1', '#7ea2d6'],
  '#6fa0d5': ['#6fa0d5', '#adb9c1', '#65788a', '#7ea2d6'],
  '#adb9c1': ['#adb9c1', '#6fa0d5', '#65788a', '#7ea2d6'],
  '#7ea2d6': ['#7ea2d6', '#a6cfc5', '#6fa0d5', '#65788a'],
  '#7dbfb2': ['#7dbfb2', '#d7db96', '#a6cfc5', '#b7bf4e'],
  '#d7db96': ['#d7db96', '#7dbfb2', '#b7bf4e', '#a6cfc5'],
  '#a6cfc5': ['#a6cfc5', '#7ea2d6', '#d7db96', '#7dbfb2'],
  '#b7bf4e': ['#b7bf4e', '#d7db96', '#7dbfb2', '#ac918f'],
  '#b97a3a': ['#b97a3a', '#cbd376', '#cc8b85', '#ac918f'],
  '#cbd376': ['#cbd376', '#b97a3a', '#ac918f', '#b7bf4e'],
  '#ac918f': ['#ac918f', '#bababa', '#b7bf4e', '#cbd376'],
  '#b08b8a': ['#b08b8a', '#c2a29e', '#d6c7b0', '#65788a'],
  '#c2a29e': ['#c2a29e', '#d6c7b0', '#b08b8a', '#d16d73'],
  '#d6c7b0': ['#d6c7b0', '#c2a29e', '#d16d73', '#b08b8a'],
  '#6f7780': ['#6f7780', '#bababa', '#ac918f', '#adb9c1'],
  '#bababa': ['#bababa', '#6f7780', '#ac918f', '#adb9c1'],
};

export function getHierarchicalColor(
  collectionId: string,
  parentId: string | null,
  collections: ApiCollection[],
  pendingParentUpdates: Map<string, string | null> = new Map(),
): string {
  const getParentId = (id: string) => {
    return pendingParentUpdates.has(id)
      ? pendingParentUpdates.get(id)!
      : (collections.find((p) => p.id === id)?.parentId ?? null);
  };

  const getOriginalColor = (id: string) => {
    return collections.find((p) => p.id === id)?.color ?? '#65788a';
  };

  let depth = 0;
  let currParentId = parentId;
  let lastId = collectionId;

  while (currParentId) {
    depth++;
    lastId = currParentId;
    currParentId = getParentId(currParentId);
  }

  const rootColor = getOriginalColor(lastId);
  const family = COLOR_SHADE_FAMILIES[rootColor] || [rootColor];
  return family[depth % family.length];
}

/** Sidebar order: position first, then name, so equal positions never fall back to fetch order. */
export function compareCollections(a: ApiCollection, b: ApiCollection): number {
  return a.orderValue - b.orderValue || a.name.localeCompare(b.name);
}

/** A collection preceded by the ones above it, outermost first; empty when it is not in the list. */
export function collectionTrail(id: string, collections: ApiCollection[]): ApiCollection[] {
  const byId = new Map(collections.map((collection) => [collection.id, collection]));
  const trail: ApiCollection[] = [];
  let current = byId.get(id);
  while (current && !trail.includes(current)) {
    trail.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return trail;
}

/** Visible children of one collection, in the same order as the sidebar tree. */
export function childCollectionsOf(collections: ApiCollection[], parentId: string): ApiCollection[] {
  return collections.filter((c) => c.parentId === parentId && !c.isArchived && !c.isInbox).sort(compareCollections);
}

// Flatten the visible (non-inbox, non-archived) collections into a depth-annotated,
// order-sorted list suitable for a single sortable list with indentation.
export function flattenCollections(collections: ApiCollection[]): FlatCollection[] {
  const visible = collections.filter((p) => !p.isArchived && !p.isInbox);
  const childrenOf = new Map<string | null, ApiCollection[]>();
  for (const p of visible) {
    const key = p.parentId && visible.some((v) => v.id === p.parentId) ? p.parentId : null;
    const list = childrenOf.get(key) ?? [];
    list.push(p);
    childrenOf.set(key, list);
  }
  for (const list of childrenOf.values()) {
    list.sort(compareCollections);
  }
  const out: FlatCollection[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const p of childrenOf.get(parentId) ?? []) {
      out.push({ id: p.id, name: p.name, color: p.color, parentId, depth });
      walk(p.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}
