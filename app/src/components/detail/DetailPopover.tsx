import { useCallback, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useDialogKeys } from '../../hooks/useDialogKeys';
import { useExclusiveMenu } from '../../hooks/useExclusiveMenu';
import { useFloatingPosition } from '../../hooks/useFloatingPosition';
import { useOutsidePress } from '../../hooks/useOutsidePress';

interface DetailPopoverProps {
  /** Names both the button and the dialog it opens. */
  label: string;
  triggerRef: RefObject<HTMLButtonElement | null>;
  triggerClassName: string;
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
}

/**
 * A button that opens a small form next to it. It renders inside the panel, not in a portal,
 * because the phone sheet is modal and would hide anything outside it from assistive technology.
 */
export function DetailPopover({ label, triggerRef, triggerClassName, trigger, children }: DetailPopoverProps) {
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
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {trigger}
      </button>
      {open && (
        <PopoverSurface label={label} rootRef={rootRef} triggerRef={triggerRef} onClose={close} onDismiss={dismiss}>
          {children(close)}
        </PopoverSurface>
      )}
    </span>
  );
}

function PopoverSurface({ label, rootRef, triggerRef, onClose, onDismiss, children }: {
  label: string;
  rootRef: RefObject<HTMLElement | null>;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const { top, left } = useFloatingPosition(triggerRef, surfaceRef, { placement: 'below', align: 'start', padding: 8, keepOnScreen: true }, true);
  useOutsidePress(rootRef, onDismiss);
  useExclusiveMenu(true, onDismiss);
  const onKeyDown = useDialogKeys(surfaceRef, onClose);

  return (
    <div
      ref={surfaceRef}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      className="page-menu-panel detail-field-popover"
      style={{ top, left }}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>
  );
}
