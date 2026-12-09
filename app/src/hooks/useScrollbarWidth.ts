import { useLayoutEffect } from 'react';

/**
 * Publishes the classic scrollbar width as --sbw. The page scroller reserves that
 * gutter on its right, so the top bar pads its right edge by the same amount and
 * both share one column.
 */
export function useScrollbarWidth(): void {
  useLayoutEffect(() => {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;visibility:hidden;width:100px;height:100px;overflow-y:scroll;scrollbar-gutter:stable';
    document.body.appendChild(probe);
    const width = probe.offsetWidth - probe.clientWidth;
    probe.remove();
    document.documentElement.style.setProperty('--sbw', `${width}px`);
  }, []);
}
