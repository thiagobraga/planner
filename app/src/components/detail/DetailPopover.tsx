import { useCallback, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { useDialogKeys } from '../../hooks/useDialogKeys';
import { useExclusiveMenu } from '../../hooks/useExclusiveMenu';
import { useFloatingPosition } from '../../hooks/useFloatingPosition';
import { useOutsidePress } from '../../hooks/useOutsidePress';
import { focusableIn } from '../../utils/focusTrap';

interface DetailPopoverProps {
  /** Names both the button and what it opens. */
  label: string;
  triggerRef: RefObject<HTMLButtonElement | null>;
  triggerClassName: string;
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
  /** A form by default; a menu moves between its items with the arrow keys. */
  kind?: 'dialog' | 'menu';
}

/**
 * A button that opens a small form or menu next to it. It renders inside the panel, not in a portal,
 * because the phone sheet is modal and would hide anything outside it from assistive technology.
 */
export function DetailPopover({ label, triggerRef, triggerClassName, trigger, children, kind = 'dialog' }: DetailPopoverProps) {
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
    <span ref={rootRef} className="inline-flex">
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        className={triggerClassName}
        aria-label={label}
        aria-haspopup={kind}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {trigger}
      </button>
      {open && (
        <PopoverSurface kind={kind} label={label} rootRef={rootRef} triggerRef={triggerRef} onClose={close} onDismiss={dismiss}>
          {children(close)}
        </PopoverSurface>
      )}
    </span>
  );
}

function moveInMenu(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  const items = focusableIn(event.currentTarget);
  const step = event.key === 'ArrowDown' ? 1 : -1;
  items[(items.indexOf(document.activeElement as HTMLElement) + step + items.length) % items.length]?.focus();
}

function PopoverSurface({ kind, label, rootRef, triggerRef, onClose, onDismiss, children }: {
  kind: 'dialog' | 'menu';
  label: string;
  rootRef: RefObject<HTMLElement | null>;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const { top, left } = useFloatingPosition(triggerRef, surfaceRef, { placement: 'below', align: kind === 'menu' ? 'end' : 'start', padding: 8, keepOnScreen: true }, true);
  useOutsidePress(rootRef, onDismiss);
  useExclusiveMenu(true, onDismiss);
  const onKeyDown = useDialogKeys(surfaceRef, onClose);

  return (
    <div
      ref={surfaceRef}
      role={kind}
      aria-label={label}
      tabIndex={-1}
      className={`page-menu-panel ${kind === 'menu' ? 'detail-menu' : 'detail-field-popover'}`}
      style={{ top, left }}
      onKeyDown={(event) => {
        if (kind === 'menu') moveInMenu(event);
        onKeyDown(event);
      }}
    >
      {children}
    </div>
  );
}
