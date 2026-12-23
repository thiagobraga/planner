import type { Dispatch, SetStateAction } from 'react';
import type { Task } from './task';

export interface ListTaskCreateOptions {
  /** The collection of the list; unknown until the Inbox has loaded. */
  collectionId: string | undefined;
  tasks: Task[];
  setTasks: Dispatch<SetStateAction<Task[]>>;
  setEditingId: Dispatch<SetStateAction<string | undefined>>;
  invalidate: () => Promise<void>;
}
