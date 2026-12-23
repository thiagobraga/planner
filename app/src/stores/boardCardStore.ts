import { create } from 'zustand';
import type { BoardCardState } from '../types/board';

/** Cards keyed by task id, so a card stays open through a drag or a refetch; a reload closes them all. */
export const useBoardCardStore = create<BoardCardState>((set) => ({
  openIds: new Set<string>(),
  toggleOpen: (taskId) => set(({ openIds }) => {
    const next = new Set(openIds);
    if (!next.delete(taskId)) next.add(taskId);
    return { openIds: next };
  }),
}));
