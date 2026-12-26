import { useEffect, useRef } from 'react';
import type { ContextMenuItem } from '../../types/contextMenu';
import { MenuItem } from '../toolbar/MenuButton';

/** The options of a task property in a popover: the ones its context menu shows as a submenu. */
export function TaskOptionList({ options, onDone }: { options: ContextMenuItem[]; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, []);
  return (
    <div ref={ref} role="presentation">
      {options.map(({ label, icon, checked, depth = 0, onClick }, index) => (
        <MenuItem
          key={index}
          label={label}
          icon={icon && <span style={{ paddingInlineStart: depth * 12 }}>{icon}</span>}
          checked={checked}
          onSelect={() => {
            onDone();
            onClick?.();
          }}
        />
      ))}
    </div>
  );
}
