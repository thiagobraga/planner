import { useEffect, useRef } from 'react';
import { useLocation, useMatch, useNavigate } from 'react-router';
import { Plus, X } from 'lucide-react';
import { useCollectionsTree } from '../../hooks/useCollectionsTree';
import { NARROW_VIEWPORT_QUERY, PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { useI18n } from '../../i18n/I18nContext';
import {
  COLLECTIONS_SIDEBAR_ID,
  COLLECTIONS_SIDEBAR_TOGGLE_ID,
  useCollectionsSidebarStore,
} from '../../stores/collectionsSidebarStore';
import type { CollectionSplitDirection, CollectionTreeNode } from '../../types/collections';
import { trapTab } from '../../utils/focusTrap';
import { ConfirmModal } from '../ConfirmModal';
import { CollectionRow } from './CollectionRow';
import './CollectionsSidebar.css';

const INSIDE = `#${COLLECTIONS_SIDEBAR_ID}, #${COLLECTIONS_SIDEBAR_TOGGLE_ID}, [role="menu"], [role="dialog"], .ui-context-menu-root, .color-picker-root`;

const closeSidebar = () => useCollectionsSidebarStore.getState().close();

function notifyCollectionDeleted(collectionId: string): void {
  useCollectionsSidebarStore.getState().page?.onCollectionDeleted(collectionId);
}

export function CollectionsSidebar() {
  const { pathname } = useLocation();
  const isOpen = useCollectionsSidebarStore((state) => state.isOpen);
  useEffect(() => closeSidebar, [pathname]);
  return isOpen ? <OpenCollectionsSidebar /> : null;
}

function OpenCollectionsSidebar() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const ref = useRef<HTMLElement>(null);
  const activeId = useMatch('/collection/:id')?.params.id;
  const isPhone = useMediaQuery(PHONE_QUERY);
  const canSplit = !useMediaQuery(NARROW_VIEWPORT_QUERY);
  const addRootOnOpen = useCollectionsSidebarStore((state) => state.addRootOnOpen);
  const {
    collections, addingRoot, startAddRoot, handleSaveRoot, cancelEditing,
    deleteTarget, confirmDelete, setDeleteTarget, rowProps,
  } = useCollectionsTree(activeId, { addRoot: addRootOnOpen, onCollectionDeleted: notifyCollectionDeleted });

  // Runs on every render: a menu, picker or name field that goes away leaves focus on the body.
  useEffect(() => {
    if (!deleteTarget && document.activeElement === document.body) ref.current?.focus({ preventScroll: true });
  });

  useEffect(() => {
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true });
    const closeFromOutside = (event: MouseEvent) => {
      if (event.target instanceof Element && !event.target.closest(INSIDE)) closeSidebar();
    };
    document.addEventListener('click', closeFromOutside, true);
    return () => document.removeEventListener('click', closeFromOutside, true);
  }, []);

  const handleSplit = (node: CollectionTreeNode, direction: CollectionSplitDirection) => {
    const { page, close } = useCollectionsSidebarStore.getState();
    if (page?.onSplit) page.onSplit(node.id, direction);
    else navigate(`/collection/${node.id}`);
    close();
  };

  return (
    <>
      {isPhone && <div className="collections-sidebar-scrim" aria-hidden="true" />}
      <section
        ref={ref}
        id={COLLECTIONS_SIDEBAR_ID}
        className="collections-sidebar"
        role={isPhone ? 'dialog' : undefined}
        aria-modal={isPhone || undefined}
        aria-label={t('collections.tree')}
        tabIndex={-1}
        onKeyDown={isPhone ? (event) => trapTab(event, ref.current) : undefined}
      >
        <header className="collections-sidebar-header">
          <h2 className="m-0 min-w-0 flex-1 truncate text-base leading-6 font-semibold text-ink">{t('nav.collections')}</h2>
          <button
            type="button"
            className="collections-sidebar-button"
            onClick={startAddRoot}
            title={t('page.addCollection')}
            aria-label={t('page.addCollection')}
          >
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
          {isPhone && (
            <button
              type="button"
              className="collections-sidebar-button"
              onClick={() => useCollectionsSidebarStore.getState().close({ restoreFocus: true })}
              title={t('common.close')}
              aria-label={t('common.close')}
            >
              <X size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
        </header>

        <div className="collections-sidebar-list">
          {addingRoot && (
            <div
              className="collections-index-input-row grid h-6 items-center"
              style={{ gridTemplateColumns: '24px minmax(0, 1fr)' }}
            >
              <span
                className="w-1.75 h-1.75 rounded-full justify-self-center self-center translate-y-px shrink-0 bg-border-subtle"
                aria-hidden="true"
              />
              <input
                autoFocus
                type="text"
                aria-label={t('page.collectionName')}
                placeholder={t('page.collectionName')}
                value={rowProps.editingName}
                onChange={(e) => rowProps.setEditingName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveRoot();
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    cancelEditing();
                  }
                }}
                onBlur={handleSaveRoot}
                className="collections-inline-input col-start-2 min-w-0 w-full h-6 text-sm leading-6 text-ink bg-transparent border-0 border-b border-border-subtle px-0 placeholder:text-ink-light/45"
              />
            </div>
          )}

          {collections.length === 0 && !addingRoot ? (
            <p className="m-0 py-12 text-center text-ink-light opacity-60 text-sm italic">{t('page.noCollections')}</p>
          ) : (
            collections.map((node) => (
              <CollectionRow
                key={node.id}
                node={node}
                depth={0}
                {...rowProps}
                onPick={closeSidebar}
                onSplit={canSplit ? handleSplit : undefined}
              />
            ))
          )}
        </div>
      </section>

      <ConfirmModal
        isOpen={!!deleteTarget}
        title={t('page.deleteCollection')}
        message={deleteTarget ? t('page.deleteCollectionMessage', { name: deleteTarget.name }) : ''}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
