import { useEffect, useRef, type RefObject } from 'react';
import { useLocation, useMatch } from 'react-router';
import { Folder, FolderOpen, Plus, X } from 'lucide-react';
import { useCollectionsTree } from '../../hooks/useCollectionsTree';
import { useI18n } from '../../i18n/I18nContext';
import {
  COLLECTIONS_SIDEBAR_ID,
  COLLECTIONS_SIDEBAR_TOGGLE_ID,
  useCollectionsSidebarStore,
  useCollectionsSidebarView,
} from '../../stores/collectionsSidebarStore';
import type { CollectionSplitDirection, CollectionTreeNode } from '../../types/collections';
import { keepTabInside } from '../../utils/focusTrap';
import { ConfirmModal } from '../ConfirmModal';
import { CollectionRow } from './CollectionRow';
import { CollectionsRail } from './CollectionsRail';
import './CollectionsSidebar.css';

const INSIDE = `#${COLLECTIONS_SIDEBAR_ID}, #${COLLECTIONS_SIDEBAR_TOGGLE_ID}, [role="menu"], [role="dialog"], .ui-context-menu-root, .color-picker-root`;

const closeDrawer = (options?: { restoreFocus?: boolean }) => useCollectionsSidebarStore.getState().closeDrawer(options);

const isInside = (target: EventTarget | null) => target instanceof Element && Boolean(target.closest(INSIDE));

function notifyCollectionDeleted(collectionId: string): void {
  useCollectionsSidebarStore.getState().pageHandlers?.onCollectionDeleted(collectionId);
}

function useReclaimLostFocus(ref: RefObject<HTMLElement | null>, enabled: boolean): void {
  const hadFocusRef = useRef(false);
  useEffect(() => {
    const track = ({ target }: Event) => {
      if (ref.current?.contains(target as Node)) hadFocusRef.current = true;
      else if (!isInside(target)) hadFocusRef.current = false;
    };
    document.addEventListener('focusin', track);
    document.addEventListener('pointerdown', track, true);
    return () => {
      document.removeEventListener('focusin', track);
      document.removeEventListener('pointerdown', track, true);
    };
  }, [ref]);
  useEffect(() => {
    if (!enabled || !hadFocusRef.current || document.activeElement !== document.body) return;
    ref.current?.focus({ preventScroll: true });
  });
}

export function CollectionsSidebar() {
  const { pathname } = useLocation();
  const { isPhone, isDrawer } = useCollectionsSidebarView();
  const addRootRequest = useCollectionsSidebarStore((state) => state.addRootRequest);
  // The URL changes before a lazy page renders, so the drawer can already belong to the new route.
  useEffect(() => {
    if (useCollectionsSidebarStore.getState().openedAt !== pathname) closeDrawer();
  }, [pathname]);
  useEffect(() => () => closeDrawer(), [isPhone]);
  return isDrawer || !isPhone ? <SidebarPanel key={addRootRequest} /> : null;
}

function SidebarHeader({ isPhone, isExpanded, onAddRoot }: {
  isPhone: boolean;
  isExpanded: boolean;
  onAddRoot: () => void;
}) {
  const { t } = useI18n();
  const toggle = useCollectionsSidebarStore((state) => state.toggle);
  const FolderIcon = isExpanded ? FolderOpen : Folder;

  return (
    <header className="collections-sidebar-header">
      {!isPhone && (
        <button
          id={COLLECTIONS_SIDEBAR_TOGGLE_ID}
          type="button"
          className="collections-sidebar-button collections-sidebar-toggle"
          aria-label={t('collections.sidebar')}
          title={t('collections.sidebar')}
          aria-expanded={isExpanded}
          aria-controls={COLLECTIONS_SIDEBAR_ID}
          onClick={toggle}
        >
          <FolderIcon size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      )}
      {(isPhone || isExpanded) && (
        <>
          <h2 className="m-0 min-w-0 flex-1 truncate text-base leading-6 font-semibold text-ink">{t('nav.collections')}</h2>
          <button
            type="button"
            className="collections-sidebar-button"
            onClick={onAddRoot}
            title={t('page.addCollection')}
            aria-label={t('page.addCollection')}
          >
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </>
      )}
      {isPhone && (
        <button
          type="button"
          className="collections-sidebar-button"
          onClick={() => closeDrawer({ restoreFocus: true })}
          title={t('common.close')}
          aria-label={t('common.close')}
        >
          <X size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      )}
    </header>
  );
}

function SidebarPanel() {
  const { t } = useI18n();
  const ref = useRef<HTMLElement>(null);
  const activeId = useMatch('/collection/:id')?.params.id;
  const { isPhone, isExpanded } = useCollectionsSidebarView();
  const splitOnPage = useCollectionsSidebarStore((state) => state.pageHandlers?.onSplit);
  const addRootOnOpen = useCollectionsSidebarStore((state) => state.addRootOnOpen);
  const {
    collections, addingRoot, startAddRoot, handleSaveRoot, cancelEditing,
    deleteTarget, confirmDelete, setDeleteTarget, rowProps,
  } = useCollectionsTree(activeId, { addRoot: addRootOnOpen, onCollectionDeleted: notifyCollectionDeleted });

  useReclaimLostFocus(ref, !deleteTarget);
  useEffect(() => {
    if (isPhone && !ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true });
  }, [isPhone]);

  const handleSplit = splitOnPage && ((node: CollectionTreeNode, direction: CollectionSplitDirection) => {
    splitOnPage(node.id, direction);
    closeDrawer();
  });

  return (
    <>
      {isPhone && <div className="collections-sidebar-scrim" aria-hidden="true" onClick={() => closeDrawer()} />}
      <section
        ref={ref}
        id={COLLECTIONS_SIDEBAR_ID}
        className="collections-sidebar"
        role={isPhone ? 'dialog' : undefined}
        aria-modal={isPhone || undefined}
        aria-label={t('collections.tree')}
        tabIndex={-1}
        inert={Boolean(deleteTarget)}
        onKeyDown={isPhone ? (event) => keepTabInside(event, ref.current) : undefined}
      >
        <SidebarHeader isPhone={isPhone} isExpanded={isExpanded} onAddRoot={startAddRoot} />

        {isPhone || isExpanded ? (
          <div className="collections-sidebar-list">
            {addingRoot && (
              <div
                className="collections-index-input-row grid h-6 items-center"
                style={{ gridTemplateColumns: '24px minmax(0, 1fr)' }}
              >
                <span
                  className="w-1.75 h-1.75 rounded-full justify-self-center self-center -translate-x-1 translate-y-px shrink-0 bg-border-subtle"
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
                  onPick={() => closeDrawer()}
                  onSplit={handleSplit}
                />
              ))
            )}
          </div>
        ) : (
          <CollectionsRail
            collections={collections}
            activeId={activeId}
            collapsedIds={rowProps.collapsedIds}
            onToggleCollapsed={rowProps.onToggleCollapsed}
          />
        )}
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
