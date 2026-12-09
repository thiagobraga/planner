import { useLayoutEffect, useRef } from 'react';

let dismissActiveMenu: (() => void) | undefined;

export function useExclusiveMenu(open: boolean, onDismiss: () => void) {
  const onDismissRef = useRef(onDismiss);
  useLayoutEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useLayoutEffect(() => {
    if (!open) return;
    dismissActiveMenu?.();
    const dismiss = () => onDismissRef.current();
    dismissActiveMenu = dismiss;
    return () => {
      if (dismissActiveMenu === dismiss) dismissActiveMenu = undefined;
    };
  }, [open]);
}
