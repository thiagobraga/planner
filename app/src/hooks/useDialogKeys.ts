import { useEffect, type KeyboardEvent, type RefObject } from 'react';
import { focusableIn, keepTabInside } from '../utils/focusTrap';

/** Keyboard rules of a small dialog: focus starts inside, Tab stays inside, and Escape closes this one only. */
export function useDialogKeys(ref: RefObject<HTMLElement | null>, onEscape: () => void) {
  useEffect(() => {
    const root = ref.current;
    if (!root || root.contains(document.activeElement)) return;
    (focusableIn(root)[0] ?? root).focus();
  }, [ref]);

  return (event: KeyboardEvent) => {
    if (event.key === 'Tab') {
      event.stopPropagation();
      keepTabInside(event, ref.current);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onEscape();
    }
  };
}
