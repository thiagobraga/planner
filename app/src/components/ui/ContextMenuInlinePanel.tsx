import { useLayoutEffect, useRef, useState } from 'react';
import type { InlinePanelProps } from '../../types/contextMenu';

export function ContextMenuInlinePanel({ position, children }: InlinePanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ top: position.y, left: position.x });

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const fit = () => {
      const rect = panel.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const padding = 8;
      const bottom = document.documentElement.clientHeight - padding;
      const left =
        vw < 640
          ? (vw - rect.width) / 2
          : position.x + rect.width > vw - padding ? vw - rect.width - padding : position.x;
      const top = position.y + rect.height > bottom ? bottom - rect.height : position.y;
      setCoords({ top: Math.max(padding, top), left: Math.max(padding, left) });
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [position]);

  return (
    <div
      ref={panelRef}
      className="ui-context-menu-inline-panel fixed z-50 max-h-[calc(100dvh-16px)] overflow-y-auto rounded-md border border-border bg-(--planner-overlay-bg,var(--color-cream)) shadow-medium pointer-events-auto"
      style={{ top: coords.top, left: coords.left }}
    >
      {children}
    </div>
  );
}
