import type { ApiCollection } from '../types/api';
import type { CollectionTreeNode } from '../types/collections';

// Build a nested, order-sorted tree from the flat collection list. Inbox and
// archived collections are excluded - Inbox has its own top-level nav item.
export function buildCollectionTree(collections: ApiCollection[]): CollectionTreeNode[] {
  const visible = collections.filter((p) => !p.isArchived && !p.isInbox);
  const byId = new Map<string, CollectionTreeNode>();
  visible.forEach((p) =>
    byId.set(p.id, {
      id: p.id,
      name: p.name,
      color: p.color,
      parentId: p.parentId,
      orderValue: p.orderValue,
      isInbox: p.isInbox,
      children: [],
    }),
  );

  const roots: CollectionTreeNode[] = [];
  byId.forEach((node) => {
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  });

  const sortRec = (nodes: CollectionTreeNode[]) => {
    nodes.sort((a, b) => a.orderValue - b.orderValue || a.name.localeCompare(b.name));
    nodes.forEach((n) => sortRec(n.children));
  };
  sortRec(roots);
  return roots;
}
