import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useMatch } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { fetchCollections } from '../../api/client';
import { usePreferences } from '../../hooks/usePreferences';
import { useUpdatePreferences } from '../../hooks/useUpdatePreferences';
import { useI18n } from '../../i18n/I18nContext';
import { isProduction } from '../../utils/environment';
import { APP_VERSION } from '../../utils/version';
import { useCollectionsSidebarView } from '../../stores/collectionsSidebarStore';
import { CollectionsSidebarToggle } from '../collections/CollectionsSidebarToggle';
import { UpdateToast } from '../UpdateToast';
import { PlannerIcon } from './navIcons';
import { NAV_ITEMS } from './navItems';
import { readPhoneLabels, writePhoneLabels } from './phoneLabels';
import { InboxTopBarItem, TopBarItem } from './TopBarItem';
import { TopBarMenus } from './TopBarMenus';
import type { PhoneLabels, TopBarMenuState, TopBarProps } from '../../types/navigation';
import './TopBar.css';
import { isNativeContextMenu } from '../../utils/contextMenu';

const MENU_ROUTES = /^\/(settings|history|help|changelog|admin|styleguide)(\/|$)/;

export function TopBar({ onOpenSearch, onOpenShortcuts, updateAvailable = false }: TopBarProps) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const { isDrawer: behindDrawer } = useCollectionsSidebarView();
  const activeCollectionId = useMatch('/collection/:id')?.params.id;
  const [lastCollectionId, setLastCollectionId] = useState<string>();
  const { data: collections } = useQuery({
    queryKey: ['collections'],
    queryFn: fetchCollections,
    enabled: Boolean(activeCollectionId || lastCollectionId),
  });
  const activeCollection = collections?.find((collection) =>
    collection.id === activeCollectionId && !collection.isArchived && !collection.isInbox,
  );
  if (activeCollection && activeCollection.id !== lastCollectionId) setLastCollectionId(activeCollection.id);
  const lastCollection = collections?.find((collection) =>
    collection.id === lastCollectionId && !collection.isArchived && !collection.isInbox,
  );
  const collectionsTarget = !activeCollectionId && pathname !== '/collections' && lastCollection
    ? `/collection/${lastCollection.id}`
    : '/collections';
  const { data: preferences } = usePreferences();
  const mutation = useUpdatePreferences();
  const navStyle = preferences?.navStyle ?? 'icon-left';
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 640px)').matches);
  const [menu, setMenu] = useState<TopBarMenuState | null>(null);
  const [phoneLabels, setPhoneLabels] = useState<PhoneLabels>(readPhoneLabels);
  const changePhoneLabels = (value: PhoneLabels) => { writePhoneLabels(value); setPhoneLabels(value); };
  const triggerRef = useRef<HTMLElement | null>(null);
  const barRef = useRef<HTMLElement>(null);
  const closeMenu = useCallback(() => {
    setMenu(null);
    triggerRef.current?.focus();
    triggerRef.current = null;
  }, []);
  const dismissMenu = () => {
    setMenu(null);
    triggerRef.current = null;
  };

  useEffect(() => {
    const query = window.matchMedia('(max-width: 640px)');
    const change = (event: MediaQueryListEvent) => { setMobile(event.matches); setMenu(null); };
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);

  const toggleMenu = (trigger: HTMLButtonElement) => {
    if (menu?.kind === 'menu') { closeMenu(); return; }
    triggerRef.current = trigger;
    const rect = trigger.getBoundingClientRect();
    const bar = (barRef.current ?? trigger).getBoundingClientRect();
    setMenu({ kind: 'menu', position: { x: rect.right, y: mobile ? bar.top : bar.bottom } });
  };
  const openStyleMenu = (x: number, y: number, trigger: HTMLElement | null = null) => {
    triggerRef.current = trigger;
    setMenu({ kind: 'style', position: { x, y } });
  };
  const menuRouteActive = MENU_ROUTES.test(pathname);

  return (
    <header
      ref={barRef}
      inert={behindDrawer}
      className="topbar"
      data-nav-style={navStyle}
      data-phone-labels={phoneLabels}
      onContextMenu={(event) => {
        if (isNativeContextMenu(event)) return;
        event.preventDefault();
        openStyleMenu(event.clientX, event.clientY);
      }}
      onKeyDown={(event) => {
        if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          const active = document.activeElement instanceof HTMLElement && event.currentTarget.contains(document.activeElement)
            ? document.activeElement
            : null;
          openStyleMenu(rect.left + 16, rect.bottom, active);
        }
      }}
    >
      <CollectionsSidebarToggle placement="bar" />
      <div className="topbar-row">
        <div className="topbar-brand">
          <span className="topbar-brand-name">Bullet<b>Planner</b>{!isProduction() && <em> dev</em>}</span>
        </div>
        <nav className="topbar-nav" aria-label={t('nav.main')}>
          {NAV_ITEMS.map((item) => item.to === '/inbox'
            ? <InboxTopBarItem key={item.to} item={item} />
            : <TopBarItem key={item.to} item={item} destination={item.to === '/collections' ? collectionsTarget : undefined} />)}
        </nav>
        <div className="topbar-actions">
          <div className="topbar-version-cluster">
            <Link
              to="/changelog"
              className="topbar-version"
              title={t('nav.openChangelog', { version: APP_VERSION })}
              aria-label={t('nav.openChangelog', { version: APP_VERSION })}
              aria-current={pathname === '/changelog' ? 'page' : undefined}
            >
              v{APP_VERSION}
            </Link>
            <UpdateToast updateAvailable={updateAvailable} />
          </div>
          <button type="button" className="topbar-search topbar-icon-button" aria-label={t('common.search')} onClick={onOpenSearch}><Search size={16} /></button>
          <button
            type="button"
            className={`topbar-menu-button topbar-icon-button${menuRouteActive ? ' topbar-icon-button--active' : ''}`}
            aria-label={t('nav.menu')}
            aria-haspopup="menu"
            aria-current={menuRouteActive ? 'page' : undefined}
            aria-expanded={menu?.kind === 'menu'}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => toggleMenu(event.currentTarget)}
          >
            <PlannerIcon width={16} height={16} className="topbar-menu-icon" />
            {updateAvailable && <span className="topbar-update-dot" aria-hidden="true" />}
          </button>
        </div>
      </div>
      {menu && <TopBarMenus menu={menu} mobile={mobile} navStyle={navStyle} saving={mutation.isPending} onStyleChange={(style) => mutation.mutate({ navStyle: style })} phoneLabels={phoneLabels} onPhoneLabelsChange={changePhoneLabels} onClose={closeMenu} onSuperseded={dismissMenu} onOpenSearch={onOpenSearch} onOpenShortcuts={onOpenShortcuts} updateAvailable={updateAvailable} />}
      {mutation.isError && <p role="alert" className="topbar-error">{t('nav.styleSaveError')}</p>}
    </header>
  );
}
