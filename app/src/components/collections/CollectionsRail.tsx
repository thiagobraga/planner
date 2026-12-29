import { Link } from 'react-router';
import type { CollectionsRailProps, CollectionTreeNode } from '../../types/collections';
import { CollectionCaret } from './CollectionCaret';

function RailNode({ node, ...props }: Omit<CollectionsRailProps, 'collections'> & { node: CollectionTreeNode }) {
  const hasChildren = node.children.length > 0;
  const isExpanded = !props.collapsedIds.has(node.id);
  const childrenId = `collection-children-${node.id}`;

  return (
    <div className="collections-index-node">
      <div className="collections-rail-row">
        {hasChildren && (
          <CollectionCaret
            name={node.name}
            isExpanded={isExpanded}
            controls={childrenId}
            onToggle={() => props.onToggleCollapsed(node.id)}
          />
        )}
        <Link
          to={`/collection/${node.id}`}
          className="collections-rail-link"
          aria-label={node.name}
          aria-current={props.activeId === node.id ? 'page' : undefined}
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
      </div>
      {hasChildren && (
        <div id={childrenId} role="group" aria-label={node.name} hidden={!isExpanded}>
          {node.children.map((child) => <RailNode key={child.id} node={child} {...props} />)}
        </div>
      )}
    </div>
  );
}

export function CollectionsRail({ collections, ...props }: CollectionsRailProps) {
  return (
    <div className="collections-rail">
      {collections.map((node) => <RailNode key={node.id} node={node} {...props} />)}
    </div>
  );
}
