import { flushSync } from 'react-dom';
import { create } from 'zustand';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import type { CollectionSplitDirection } from '../types/collections';

export const COLLECTIONS_SIDEBAR_ID = 'collections-sidebar';
export const COLLECTIONS_SIDEBAR_TOGGLE_ID = 'collections-sidebar-toggle';

const PINNED_STORAGE_KEY = 'planner.collections.sidebarPinned.v1';

function loadPinned(): boolean {
  try {
    return localStorage.getItem(PINNED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function savePinned(isPinned: boolean): void {
  try {
    localStorage.setItem(PINNED_STORAGE_KEY, String(isPinned));
  } catch {
    // Storage can be unavailable (private mode); the pin then lasts until the next load.
  }
}

const isPhoneViewport = () => window.matchMedia(PHONE_QUERY).matches;

interface CollectionsPageHandlers {
  onSplit?: (collectionId: string, direction: CollectionSplitDirection) => void;
  onCollectionDeleted: (collectionId: string) => void;
}

interface CollectionsSidebarState {
  /** Open until the next pick, outside click, Esc or route change. A pinned sidebar shows without it. */
  isOpen: boolean;
  isPinned: boolean;
  addRootOnOpen: boolean;
  addRootRequest: number;
  openedAt: string | null;
  pageHandlers: CollectionsPageHandlers | null;
  open: (options?: { addRoot?: boolean }) => void;
  close: (options?: { restoreFocus?: boolean }) => void;
  toggle: () => void;
  setPinned: (isPinned: boolean) => void;
  registerPage: (handlers: CollectionsPageHandlers) => () => void;
}

export const useCollectionsSidebarStore = create<CollectionsSidebarState>((set, get) => ({
  isOpen: false,
  isPinned: loadPinned(),
  addRootOnOpen: false,
  addRootRequest: 0,
  openedAt: null,
  pageHandlers: null,
  open: ({ addRoot = false } = {}) => set((state) => ({
    isOpen: !state.isPinned || isPhoneViewport(),
    addRootOnOpen: addRoot,
    addRootRequest: state.addRootRequest + (addRoot ? 1 : 0),
    openedAt: window.location.pathname,
  })),
  close: ({ restoreFocus = false } = {}) => {
    if (!get().isOpen) {
      set({ addRootOnOpen: false });
      return;
    }
    const closed = { isOpen: false, addRootOnOpen: false, openedAt: null };
    if (!restoreFocus) {
      set(closed);
      return;
    }
    // The toggle can sit in the inert page, and takes focus only once that is rendered away.
    flushSync(() => set(closed));
    document.getElementById(COLLECTIONS_SIDEBAR_TOGGLE_ID)?.focus({ preventScroll: true });
  },
  toggle: () => {
    const { isOpen, isPinned, open, close, setPinned } = get();
    if (isPinned && !isPhoneViewport()) {
      setPinned(false);
      close();
    } else if (isOpen) close();
    else open();
  },
  setPinned: (isPinned) => {
    savePinned(isPinned);
    set({ isPinned, isOpen: !isPinned, openedAt: window.location.pathname });
  },
  registerPage: (handlers) => {
    set({ pageHandlers: handlers });
    return () => set((state) => (state.pageHandlers === handlers ? { pageHandlers: null } : state));
  },
}));

export function useCollectionsSidebarView() {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const isOpen = useCollectionsSidebarStore((state) => state.isOpen);
  const isPinned = useCollectionsSidebarStore((state) => state.isPinned) && !isPhone;
  return { isPhone, isPinned, isShown: isOpen || isPinned, isDrawer: isOpen && isPhone };
}
