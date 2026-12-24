import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { StoreSection, Task } from './task';

type Setter<T> = Dispatch<SetStateAction<T>>;

export interface InboxTaskRowsOptions {
  /** The Inbox itself; unknown until it has loaded. */
  collectionId: string | undefined;
  tasksRef: MutableRefObject<Task[]>;
  setTasks: Setter<Task[]>;
  setEditingId: Setter<string | undefined>;
  setSelectedId: Setter<string | undefined>;
  setIndentError: Setter<boolean>;
  invalidate: () => Promise<void>;
  hideCompletedTasks: boolean;
  includeCompleted: boolean;
}

export interface InboxDeletingSection {
  id: string;
  name: string;
  taskCount: number;
}

export interface InboxSectionMenu {
  sectionId: string;
  position: { x: number; y: number };
}

export interface InboxSectionsOptions {
  inboxCollectionId: string | undefined;
  sections: StoreSection[];
  setSections: Setter<StoreSection[]>;
  tasks: Task[];
  setTasks: Setter<Task[]>;
  setEditingSectionId: Setter<string | null>;
  setSectionContextMenu: Setter<InboxSectionMenu | null>;
  deletingSection: InboxDeletingSection | null;
  setDeletingSection: Setter<InboxDeletingSection | null>;
  invalidate: () => Promise<void>;
}
