import { useEffect, useRef, type ReactNode } from 'react';
import { closeTaskDetails, useTaskDetailStore } from '../../stores/taskDetailStore';
import { keepTabInside } from '../../utils/focusTrap';
import type { DetailLayout } from '../../types/detail';

/**
 * Desktop: a non-modal aside, focus stays where the user clicked unless they
 * opened it from the keyboard. Phone: a modal bottom sheet that keeps Tab
 * inside and closes from its scrim.
 */
export function DetailFrame({ layout, label, children }: { layout: DetailLayout; label: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const focusRequest = useTaskDetailStore((s) => s.focusRequest);
  const handledFocusRequestRef = useRef(0);
  const modal = layout === 'sheet';

  useEffect(() => {
    if (!modal && focusRequest === handledFocusRequestRef.current) return;
    handledFocusRequestRef.current = focusRequest;
    ref.current?.focus({ preventScroll: true });
  }, [focusRequest, modal]);

  if (modal) {
    return (
      <>
        <div className="detail-sheet-scrim" aria-hidden="true" onClick={() => closeTaskDetails()} />
        <div
          ref={ref as React.RefObject<HTMLDivElement>}
          role="dialog"
          aria-modal="true"
          aria-label={label}
          tabIndex={-1}
          className="detail-panel detail-panel--sheet"
          onKeyDown={(event) => keepTabInside(event, ref.current)}
        >
          <span className="detail-sheet-handle" aria-hidden="true" />
          {children}
        </div>
      </>
    );
  }
  return (
    <aside ref={ref} aria-label={label} tabIndex={-1} className={`detail-panel detail-panel--${layout}`}>
      {children}
    </aside>
  );
}
