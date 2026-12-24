import { create } from 'zustand';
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
  /** What the Collections page answers for while it is on screen. */
  page: CollectionsPageHandlers | null;
  open: (options?: { addRoot?: boolean }) => void;
  close: (options?: { restoreFocus?: boolean }) => void;
  toggle: () => void;
  registerPage: (handlers: CollectionsPageHandlers) => () => void;
}

/** React fires no blur when a focused field unmounts, and blur is what saves a name being typed. */
function commitFocusedDraft(): void {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && focused.closest(`#${COLLECTIONS_SIDEBAR_ID}`)) focused.blur();
}

export const useCollectionsSidebarStore = create<CollectionsSidebarState>((set, get) => ({
  isOpen: false,
  addRootOnOpen: false,
  page: null,
  open: ({ addRoot = false } = {}) => set({ isOpen: true, addRootOnOpen: addRoot }),
  close: ({ restoreFocus = false } = {}) => {
    if (!get().isOpen) return;
    commitFocusedDraft();
    set({ isOpen: false, addRootOnOpen: false });
    if (restoreFocus) document.getElementById(COLLECTIONS_SIDEBAR_TOGGLE_ID)?.focus({ preventScroll: true });
  },
  toggle: () => (get().isOpen ? get().close() : get().open()),
  registerPage: (handlers) => {
    set({ page: handlers });
    return () => set((state) => (state.page === handlers ? { page: null } : state));
  },
}));
