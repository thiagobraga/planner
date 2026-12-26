import { useQuery } from '@tanstack/react-query';
import { useDroppable } from '@dnd-kit/core';
import { FolderOpen } from 'lucide-react';
import { NavLink, useLocation } from 'react-router';
import { fetchCollections } from '../../api/client';
import { usePlannerDrag } from '../../contexts/usePlannerDrag';
import { useI18n } from '../../i18n/I18nContext';
import { COLLECTIONS_SIDEBAR_TOGGLE_ID, useCollectionsSidebarStore, useCollectionsSidebarView } from '../../stores/collectionsSidebarStore';
import type { CollectionDropData } from '../../types/drag';
import type { NavItem, TopBarItemProps } from '../../types/navigation';

export function TopBarItem({ item, ...linkProps }: TopBarItemProps) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
  const label = t(item.labelKey);
  return (
    <NavLink
      {...linkProps}
      onClick={(event) => {
        if (event.detail > 0) event.currentTarget.blur();
      }}
      to={item.to}
      className={`topbar-item${active ? ' topbar-item--active' : ''}`}
    >
      <TabContent Icon={item.Icon} label={label} />
    </NavLink>
  );
}

function TabContent({ Icon, label }: { Icon: NavItem['Icon']; label: string }) {
  return (
    <>
      <span className="topbar-item-icon" aria-hidden="true"><Icon size={16} strokeWidth={1.5} /></span>
      <span className="topbar-item-label" data-label={label}>{label}</span>
    </>
  );
}

export function CollectionsTab() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const { isDrawer } = useCollectionsSidebarView();
  const toggle = useCollectionsSidebarStore((state) => state.toggle);
  const active = pathname === '/collections' || pathname.startsWith('/collection/');
  return (
    <button
      id={COLLECTIONS_SIDEBAR_TOGGLE_ID}
      type="button"
      className={`topbar-item${active ? ' topbar-item--active' : ''}`}
      aria-haspopup="dialog"
      aria-expanded={isDrawer}
      aria-current={active ? 'page' : undefined}
      onClick={toggle}
    >
      <TabContent Icon={FolderOpen} label={t('nav.collections')} />
    </button>
  );
}

export function InboxTopBarItem({ item }: TopBarItemProps) {
  const { activeDrag, overId } = usePlannerDrag();
  const { data: collections = [] } = useQuery({
    queryKey: ['collections'],
    queryFn: fetchCollections,
    enabled: activeDrag?.kind === 'task',
  });
  const inboxId = collections.find((collection) => collection.isInbox)?.id;
  const data: CollectionDropData | undefined = inboxId
    ? { kind: 'collection', collectionId: inboxId, isInbox: true, parentId: null }
    : undefined;
  // Always enabled: drop targets are measured before a drag starts, and the
  // collections that name the Inbox only load once one does. Until then the
  // target has no data, which drop handlers treat as no target.
  const { setNodeRef } = useDroppable({ id: 'topbar-inbox', data });
  return (
    <TopBarItem
      item={item}
      ref={setNodeRef}
      data-drop-target={activeDrag?.kind === 'task' && overId === 'topbar-inbox' ? 'true' : undefined}
      onClickCapture={(event) => { if (activeDrag) event.preventDefault(); }}
    />
  );
}
