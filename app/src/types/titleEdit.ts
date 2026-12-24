import type { Dispatch, SetStateAction } from 'react';
import type { ApiTask } from './api';
import type { Task } from './task';

export interface TitleEditOptions {
  /** The collection these rows are of. Leave it out where rows of every collection show. */
  collectionId?: string;
  getRows: () => Task[];
  setRows: (updater: (prev: Task[]) => Task[]) => void;
  setEditingId: Dispatch<SetStateAction<string | undefined>>;
  /** Reads the rows from the server again. */
  refresh: () => void;
  /** The saved task as a row of this view. */
  toRow: (saved: ApiTask, before: Task) => Task;
}
