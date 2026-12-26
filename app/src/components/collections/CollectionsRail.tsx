import { Link } from 'react-router';
import type { CollectionTreeNode } from '../../types/collections';

const inTreeOrder = (nodes: CollectionTreeNode[]): CollectionTreeNode[] =>
  nodes.flatMap((node) => [node, ...inTreeOrder(node.children)]);

export function CollectionsRail({ collections, activeId }: { collections: CollectionTreeNode[]; activeId?: string }) {
  return (
    <div className="collections-rail">
      {inTreeOrder(collections).map((node) => (
        <Link
          key={node.id}
          to={`/collection/${node.id}`}
          className="collections-rail-link"
          aria-label={node.name}
          aria-current={activeId === node.id ? 'page' : undefined}
          title={node.name}
          onClick={(event) => {
            if (event.detail > 0) event.currentTarget.blur();
          }}
        >
          <span
            className="w-1.75 h-1.75 rounded-full translate-y-px shrink-0 filter-[saturate(0.55)]"
            style={{ backgroundColor: node.color }}
            aria-hidden="true"
          />
        </Link>
      ))}
    </div>
  );
}
