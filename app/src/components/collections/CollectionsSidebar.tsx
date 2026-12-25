import { useEffect, useRef, useState, type RefObject } from 'react';
import { useLocation, useMatch } from 'react-router';
import { Pin, Plus, X } from 'lucide-react';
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
import './CollectionsSidebar.css';

const INSIDE = `#${COLLECTIONS_SIDEBAR_ID}, #${COLLECTIONS_SIDEBAR_TOGGLE_ID}, [role="menu"], [role="dialog"], .ui-context-menu-root, .color-picker-root`;

const closeSidebar = () => useCollectionsSidebarStore.getState().close();

const isInside = (target: EventTarget | null) => target instanceof Element && Boolean(target.closest(INSIDE));

function notifyCollectionDeleted(collectionId: string): void {
  useCollectionsSidebarStore.getState().pageHandlers?.onCollectionDeleted(collectionId);
}

function useOutsideClick(onOutsideClick: () => void): void {
  useEffect(() => {
    let pressedInside = false;
    const trackPress = (event: PointerEvent) => {
      pressedInside = isInside(event.target);
    };
    const handleClick = (event: MouseEvent) => {
      if (!pressedInside && !isInside(event.target)) onOutsideClick();
      pressedInside = false;
    };
    document.addEventListener('pointerdown', trackPress, true);
    document.addEventListener('click', handleClick, true);
    return () => {
      document.removeEventListener('pointerdown', trackPress, true);
      document.removeEventListener('click', handleClick, true);
    };
  }, [onOutsideClick]);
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
  const { isShown } = useCollectionsSidebarView();
  const addRootRequest = useCollectionsSidebarStore((state) => state.addRootRequest);
  // The URL changes before a lazy page renders, so the sidebar can already belong to the new route.
  useEffect(() => {
    if (useCollectionsSidebarStore.getState().openedAt !== pathname) closeSidebar();
  }, [pathname]);
  useEffect(() => closeSidebar, []);
  return isShown ? <OpenCollectionsSidebar key={addRootRequest} /> : null;
}

function SidebarHeader({ isPhone, isPinned, onAddRoot }: {
  isPhone: boolean;
  isPinned: boolean;
  onAddRoot: () => void;
}) {
  const { t } = useI18n();
  const setPinned = useCollectionsSidebarStore((state) => state.setPinned);

  return (
    <header className="collections-sidebar-header">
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
      {!isPhone && (
        <button
          type="button"
          className="collections-sidebar-button"
          aria-pressed={isPinned}
          onClick={() => setPinned(!isPinned)}
          title={t('collections.pin')}
          aria-label={t('collections.pin')}
        >
          <Pin size={16} strokeWidth={1.5} fill={isPinned ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      )}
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
  );
}

function OpenCollectionsSidebar() {
  const { t } = useI18n();
  const ref = useRef<HTMLElement>(null);
  const activeId = useMatch('/collection/:id')?.params.id;
  const { isPhone, isPinned } = useCollectionsSidebarView();
  const [arrivedPinned] = useState(isPinned);
  const splitOnPage = useCollectionsSidebarStore((state) => state.pageHandlers?.onSplit);
  const addRootOnOpen = useCollectionsSidebarStore((state) => state.addRootOnOpen);
  const {
    collections, addingRoot, startAddRoot, handleSaveRoot, cancelEditing,
    deleteTarget, confirmDelete, setDeleteTarget, rowProps,
  } = useCollectionsTree(activeId, { addRoot: addRootOnOpen, onCollectionDeleted: notifyCollectionDeleted });

  useReclaimLostFocus(ref, !deleteTarget);
  useOutsideClick(closeSidebar);
  useEffect(() => {
    if (!arrivedPinned && !ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true });
  }, [arrivedPinned]);

  const handleSplit = splitOnPage && ((node: CollectionTreeNode, direction: CollectionSplitDirection) => {
    splitOnPage(node.id, direction);
    closeSidebar();
  });

  return (
    <>
      {isPhone && <div className="collections-sidebar-scrim" aria-hidden="true" />}
      <section
        ref={ref}
        id={COLLECTIONS_SIDEBAR_ID}
        className="collections-sidebar"
        data-pinned={isPinned || undefined}
        data-slides-in={!arrivedPinned || undefined}
        role={isPhone ? 'dialog' : undefined}
        aria-modal={isPhone || undefined}
        aria-label={t('collections.tree')}
        tabIndex={-1}
        inert={Boolean(deleteTarget)}
        onKeyDown={isPhone ? (event) => keepTabInside(event, ref.current) : undefined}
      >
        <SidebarHeader isPhone={isPhone} isPinned={isPinned} onAddRoot={startAddRoot} />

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
                onSplit={handleSplit}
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
