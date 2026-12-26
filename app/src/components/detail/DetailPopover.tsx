import { useCallback, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useDialogKeys } from '../../hooks/useDialogKeys';
import { useExclusiveMenu } from '../../hooks/useExclusiveMenu';
import { useFloatingPosition } from '../../hooks/useFloatingPosition';
import { useOutsidePress } from '../../hooks/useOutsidePress';
import type { Align } from '../../types/hooks';
import { moveFocusByArrow } from '../../utils/focusTrap';

interface DetailPopoverProps {
  label: string;
  triggerRef: RefObject<HTMLButtonElement | null>;
  triggerClassName: string;
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
  kind?: 'dialog' | 'menu';
  /** Names the trigger by this element and by what the trigger shows, instead of by `label`. */
  labelId?: string;
  surfaceClassName?: string;
  /** Which edge of the trigger the surface lines up with. */
  align?: Align;
}

/**
 * A button that opens a small form or menu next to it. It renders inside the panel, not in a portal,
 * because the phone sheet is modal and would hide anything outside it from assistive technology.
 */
export function DetailPopover({
  label, triggerRef, triggerClassName, trigger, children, kind = 'dialog', labelId,
  surfaceClassName = kind === 'menu' ? 'detail-menu' : 'detail-field-popover', align = kind === 'menu' ? 'end' : 'start',
}: DetailPopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const dismiss = useCallback(() => setOpen(false), []);
  const triggerId = useId();
  // Looked up by id rather than ref: children receive this while rendering.
  const close = useCallback(() => {
    setOpen(false);
    document.getElementById(triggerId)?.focus();
  }, [triggerId]);

  return (
    <span ref={rootRef} className="inline-flex min-w-0">
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        className={triggerClassName}
        aria-label={labelId ? undefined : label}
        aria-labelledby={labelId && `${labelId} ${triggerId}`}
        aria-haspopup={kind}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {trigger}
      </button>
      {open && (
        <PopoverSurface kind={kind} label={label} className={surfaceClassName} align={align} rootRef={rootRef} triggerRef={triggerRef} onClose={close} onDismiss={dismiss}>
          {children(close)}
        </PopoverSurface>
      )}
    </span>
  );
}

function PopoverSurface({ kind, label, className, align, rootRef, triggerRef, onClose, onDismiss, children }: {
  kind: 'dialog' | 'menu';
  label: string;
  className: string;
  align: Align;
  rootRef: RefObject<HTMLElement | null>;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const { top, left } = useFloatingPosition(triggerRef, surfaceRef, { placement: 'below', align, padding: 8, keepOnScreen: true }, true);
  useOutsidePress(rootRef, onDismiss);
  useExclusiveMenu(true, onDismiss);
  const onKeyDown = useDialogKeys(surfaceRef, onClose);

  return (
    <div
      ref={surfaceRef}
      role={kind}
      aria-label={label}
      tabIndex={-1}
      className={`page-menu-panel ${className}`}
      style={{ top, left }}
      onKeyDown={(event) => {
        if (kind === 'menu') moveFocusByArrow(event);
        onKeyDown(event);
      }}
    >
      {children}
    </div>
  );
}
