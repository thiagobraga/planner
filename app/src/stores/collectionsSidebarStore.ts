import { flushSync } from 'react-dom';
import { create } from 'zustand';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import type { CollectionSplitDirection } from '../types/collections';

export const COLLECTIONS_SIDEBAR_ID = 'collections-sidebar';
export const COLLECTIONS_SIDEBAR_TOGGLE_ID = 'collections-sidebar-toggle';

const EXPANDED_STORAGE_KEY = 'planner.collections.sidebarExpanded.v1';

function loadExpanded(): boolean {
  try {
    return localStorage.getItem(EXPANDED_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function saveExpanded(isExpanded: boolean): void {
  try {
    localStorage.setItem(EXPANDED_STORAGE_KEY, String(isExpanded));
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts until the next load.
  }
}

const isPhoneViewport = () => window.matchMedia(PHONE_QUERY).matches;

interface CollectionsPageHandlers {
  onSplit?: (collectionId: string, direction: CollectionSplitDirection) => void;
  onCollectionDeleted: (collectionId: string) => void;
}

interface CollectionsSidebarState {
  /** Desktop only. */
  isExpanded: boolean;
  /** Phones only, never saved. */
  isDrawerOpen: boolean;
  addRootOnOpen: boolean;
  addRootRequest: number;
  openedAt: string | null;
  pageHandlers: CollectionsPageHandlers | null;
  toggle: () => void;
  addRoot: () => void;
  closeDrawer: (options?: { restoreFocus?: boolean }) => void;
  registerPage: (handlers: CollectionsPageHandlers) => () => void;
}

export const useCollectionsSidebarStore = create<CollectionsSidebarState>((set, get) => ({
  isExpanded: loadExpanded(),
  isDrawerOpen: false,
  addRootOnOpen: false,
  addRootRequest: 0,
  openedAt: null,
  pageHandlers: null,
  toggle: () => {
    const { isExpanded, isDrawerOpen, closeDrawer } = get();
    if (!isPhoneViewport()) {
      saveExpanded(!isExpanded);
      set({ isExpanded: !isExpanded, addRootOnOpen: false });
    } else if (isDrawerOpen) closeDrawer();
    else set({ isDrawerOpen: true, openedAt: window.location.pathname });
  },
  addRoot: () => {
    set((state) => ({ addRootOnOpen: true, addRootRequest: state.addRootRequest + 1 }));
    if (isPhoneViewport()) {
      set({ isDrawerOpen: true, openedAt: window.location.pathname });
    } else {
      saveExpanded(true);
      set({ isExpanded: true });
    }
  },
  closeDrawer: ({ restoreFocus = false } = {}) => {
    const wasOpen = get().isDrawerOpen;
    const closed = { isDrawerOpen: false, addRootOnOpen: false, openedAt: null };
    if (!wasOpen || !restoreFocus) {
      set(closed);
      return;
    }
    // The tab sits in the inert bar, and takes focus only once that is rendered away.
    flushSync(() => set(closed));
    document.getElementById(COLLECTIONS_SIDEBAR_TOGGLE_ID)?.focus({ preventScroll: true });
  },
  registerPage: (handlers) => {
    set({ pageHandlers: handlers });
    return () => set((state) => (state.pageHandlers === handlers ? { pageHandlers: null } : state));
  },
}));

export function useCollectionsSidebarView() {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const isExpanded = useCollectionsSidebarStore((state) => state.isExpanded);
  const isDrawer = useCollectionsSidebarStore((state) => state.isDrawerOpen) && isPhone;
  return { isPhone, isExpanded, isDrawer };
}
