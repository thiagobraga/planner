import { create } from 'zustand';

// An object, so showing the same text again restarts its time on screen.
export const useNoticeStore = create<{ notice: { text: string } | null }>(() => ({ notice: null }));

export function showNotice(text: string): void {
  useNoticeStore.setState({ notice: { text } });
}
