import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Navigate, Outlet, useMatch, useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { fetchCollections } from '../api/client';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/Button';
import { CollectionSplitContext } from '../contexts/CollectionSplitContext';
import { PlannerDragEnabledContext } from '../contexts/usePlannerDrag';
import { NARROW_VIEWPORT_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { useSync } from '../hooks/useSync';
import { useI18n } from '../i18n/I18nContext';
import { CollectionNotFound } from '../components/collections/CollectionViewState';
import { useCollectionsSidebarStore, useCollectionsSidebarView } from '../stores/collectionsSidebarStore';
import type { CollectionSplitDirection, CollectionSplitPane } from '../types/collections';
import { CollectionsPage } from './CollectionsPage';
import './collectionsLayout.css';

const COLLECTION_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_SECONDARY_PANES = 3;

export function CollectionsDetailRoute() {
  const { id = '' } = useParams();
  return COLLECTION_ID.test(id) ? <CollectionsPage key={id} /> : <CollectionNotFound />;
}

export function CollectionsLayout() {
  const { t } = useI18n();
  const activeId = useMatch('/collection/:id')?.params.id;
  const validActiveId = activeId && COLLECTION_ID.test(activeId) ? activeId : undefined;
  const navigate = useNavigate();
  const isNarrowViewport = useMediaQuery(NARROW_VIEWPORT_QUERY);
  const canSplit = !isNarrowViewport;
  const detailsRef = useRef<HTMLElement>(null);
  const splitSeqRef = useRef(0);
  const [split, setSplit] = useState<{ direction: CollectionSplitDirection; panes: CollectionSplitPane[] } | null>(null);
  const splitRef = useRef(split);
  useLayoutEffect(() => {
    splitRef.current = split;
  }, [split]);

  const handleCollectionDeleted = useCallback((deletedId: string) => {
    const current = splitRef.current;
    const remaining = current ? current.panes.filter((pane) => pane.collectionId !== deletedId) : [];

    if (deletedId === validActiveId) {
      if (remaining.length > 0 && current) {
        const [first, ...rest] = remaining;
        setSplit(rest.length > 0 ? { ...current, panes: rest } : null);
        navigate(`/collection/${first.collectionId}`, { replace: true });
      } else {
        setSplit(null);
        navigate('/collections', { replace: true });
      }
      return;
    }

    if (current && remaining.length !== current.panes.length) {
      setSplit(remaining.length > 0 ? { ...current, panes: remaining } : null);
    }
  }, [navigate, validActiveId]);

  const { data: collections } = useQuery({ queryKey: ['collections'], queryFn: fetchCollections });
  const archivedActive = collections?.some((collection) => collection.id === activeId && collection.isArchived) ?? false;

  useLayoutEffect(() => {
    const scroller = detailsRef.current?.closest('main');
    if (scroller) scroller.scrollTop = 0;
  }, [activeId]);

  // Clear split panes when leaving detail view or when the active collection is archived.
  useEffect(() => {
    if (!validActiveId || archivedActive) {
      setSplit(null);
    }
  }, [validActiveId, archivedActive]);

  // Drop any secondary pane whose collection was deleted or archived.
  const activeCollectionIds = useMemo(() => {
    if (!collections) return null;
    return new Set(collections.filter((c) => !c.isArchived).map((c) => c.id));
  }, [collections]);

  const livePanes = useMemo(() => {
    if (!split) return [];
    if (!activeCollectionIds) return split.panes;
    return split.panes.filter((pane) => activeCollectionIds.has(pane.collectionId));
  }, [activeCollectionIds, split]);

  useSync(useCallback((event) => {
    if (event.entityType === 'collection' && event.eventType === 'deleted') {
      handleCollectionDeleted(event.entityId);
    }
  }, [handleCollectionDeleted]));

  const handleSplit = useCallback((collectionId: string, direction: CollectionSplitDirection) => {
    if (!canSplit || !validActiveId || archivedActive) {
      navigate(`/collection/${collectionId}`);
      return;
    }
    setSplit((prev) => {
      const existing = prev?.panes ?? [];
      if (collectionId === validActiveId) {
        return existing.length > 0 ? { direction, panes: existing } : null;
      }
      if (existing.some((pane) => pane.collectionId === collectionId)) {
        return { direction, panes: existing };
      }
      if (existing.length >= MAX_SECONDARY_PANES) {
        return { direction, panes: existing };
      }
      const nextPane: CollectionSplitPane = {
        key: `${collectionId}-${++splitSeqRef.current}`,
        collectionId,
      };
      return { direction, panes: [...existing, nextPane] };
    });
  }, [canSplit, archivedActive, navigate, validActiveId]);

  const handleClosePane = useCallback((paneKey: string) => {
    setSplit((prev) => {
      if (!prev) return null;
      const panes = prev.panes.filter((pane) => pane.key !== paneKey);
      return panes.length > 0 ? { ...prev, panes } : null;
    });
  }, []);

  const handleClosePrimary = useCallback(() => {
    const current = splitRef.current;
    if (!current || current.panes.length === 0) return;
    const panes = activeCollectionIds
      ? current.panes.filter((pane) => activeCollectionIds.has(pane.collectionId))
      : current.panes;
    if (panes.length === 0) {
      setSplit(null);
      return;
    }
    const [first, ...rest] = panes;
    setSplit(rest.length > 0 ? { ...current, panes: rest } : null);
    navigate(`/collection/${first.collectionId}`, { replace: true });
  }, [activeCollectionIds, navigate]);

  const handleNavigateSecondaryPane = useCallback((paneKey: string, targetId: string) => {
    setSplit((prev) => {
      if (!prev) return null;
      const panes = prev.panes.map((pane) =>
        pane.key === paneKey ? { ...pane, collectionId: targetId } : pane,
      );
      return { ...prev, panes };
    });
  }, []);

  const hasSplitPanes = Boolean(canSplit && validActiveId && !archivedActive && split && livePanes.length > 0);
  const splitStyle = hasSplitPanes
    ? ({ '--split-count': 1 + livePanes.length } as CSSProperties)
    : undefined;

  const splitContextValue = useMemo(
    () => ({
      onSplit: canSplit ? handleSplit : undefined,
      onCollectionDeleted: handleCollectionDeleted,
    }),
    [canSplit, handleCollectionDeleted, handleSplit],
  );

  const registerPage = useCollectionsSidebarStore((state) => state.registerPage);
  useEffect(() => registerPage(splitContextValue), [registerPage, splitContextValue]);

  return (
    <CollectionSplitContext.Provider value={splitContextValue}>
      <div className="collections-layout">
        <section
          ref={detailsRef}
          className="collections-detail-pane"
          data-split={hasSplitPanes ? split!.direction : undefined}
          style={splitStyle}
          aria-label={t('collections.details')}
        >
          {archivedActive ? (
            <Navigate to="/collections" replace />
          ) : validActiveId ? (
            <>
              <div className={hasSplitPanes ? 'collections-split-pane' : undefined}>
                <CollectionsPage
                  key={validActiveId}
                  collectionId={validActiveId}
                  onClosePane={hasSplitPanes ? handleClosePrimary : undefined}
                />
              </div>
              {hasSplitPanes && livePanes.map((pane) => (
                <div key={pane.key} className="collections-split-pane">
                  <PlannerDragEnabledContext.Provider value={false}>
                    <CollectionsPage
                      collectionId={pane.collectionId}
                      isSecondaryPane
                      onClosePane={() => handleClosePane(pane.key)}
                      onNavigateCollection={(targetId) => handleNavigateSecondaryPane(pane.key, targetId)}
                    />
                  </PlannerDragEnabledContext.Provider>
                </div>
              ))}
            </>
          ) : (
            <Outlet />
          )}
        </section>
      </div>
    </CollectionSplitContext.Provider>
  );
}

export function CollectionsLanding() {
  const { t } = useI18n();
  const openSidebar = useCollectionsSidebarStore((state) => state.open);
  const { isPinned } = useCollectionsSidebarView();
  return (
    <>
      <PageHeader title={t('nav.collections')} />
      <div className="collections-landing">
        <h2 className="m-0 font-semibold text-ink">{t('collections.select')}</h2>
        <div className="flex flex-wrap justify-center gap-3">
          {!isPinned && (
            <Button variant="primary" onClick={() => openSidebar()}>{t('collections.open')}</Button>
          )}
          <Button variant="secondary" onClick={() => openSidebar({ addRoot: true })}>{t('collections.new')}</Button>
        </div>
      </div>
    </>
  );
}
