import { flushSync } from 'react-dom';
import { create } from 'zustand';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import type { CollectionSplitDirection } from '../types/collections';

export const COLLECTIONS_SIDEBAR_ID = 'collections-sidebar';
export const COLLECTIONS_SIDEBAR_TOGGLE_ID = 'collections-sidebar-toggle';

interface CollectionsPageHandlers {
  onSplit?: (collectionId: string, direction: CollectionSplitDirection) => void;
  onCollectionDeleted: (collectionId: string) => void;
}

interface CollectionsSidebarState {
  isOpen: boolean;
  addRootOnOpen: boolean;
  openedAt: string | null;
  pageHandlers: CollectionsPageHandlers | null;
  open: (options?: { addRoot?: boolean }) => void;
  close: (options?: { restoreFocus?: boolean }) => void;
  toggle: () => void;
  registerPage: (handlers: CollectionsPageHandlers) => () => void;
}

export const useCollectionsSidebarStore = create<CollectionsSidebarState>((set, get) => ({
  isOpen: false,
  addRootOnOpen: false,
  openedAt: null,
  pageHandlers: null,
  open: ({ addRoot = false } = {}) => set({
    isOpen: true,
    addRootOnOpen: addRoot,
    openedAt: window.location.pathname,
  }),
  close: ({ restoreFocus = false } = {}) => {
    if (!get().isOpen) return;
    const closed = { isOpen: false, addRootOnOpen: false, openedAt: null };
    if (!restoreFocus) {
      set(closed);
      return;
    }
    // The toggle can sit in the inert page, and takes focus only once that is rendered away.
    flushSync(() => set(closed));
    document.getElementById(COLLECTIONS_SIDEBAR_TOGGLE_ID)?.focus({ preventScroll: true });
  },
  toggle: () => (get().isOpen ? get().close() : get().open()),
  registerPage: (handlers) => {
    set({ pageHandlers: handlers });
    return () => set((state) => (state.pageHandlers === handlers ? { pageHandlers: null } : state));
  },
}));

export function useIsBehindCollectionsDrawer(): boolean {
  const isPhone = useMediaQuery(PHONE_QUERY);
  return useCollectionsSidebarStore((state) => state.isOpen) && isPhone;
}
