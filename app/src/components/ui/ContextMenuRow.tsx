import { Check, ChevronRight } from 'lucide-react';
import type { ContextMenuItem, ContextMenuRowProps } from '../../types/contextMenu';

export function opensChild(item: ContextMenuItem): boolean {
  return Boolean(item.panel || (item.submenu && item.submenu.length > 0));
}

export function ContextMenuRow({ item, id, index, hasIcons, highlighted, submenuOpen, aim, onActivate }: ContextMenuRowProps) {
  if (item.type === 'separator') {
    return <div role="separator" className="ui-context-menu-separator relative z-10 h-px bg-border my-1 mx-3" />;
  }

  if (item.type === 'header') {
    return (
      <div role="presentation" className="ui-context-menu-header relative z-10 flex items-center px-3 mx-1 text-sm text-ink-light select-none">
        {item.label}
      </div>
    );
  }

  let itemClass = `flex items-center justify-between h-6 px-3 mx-1 rounded-xs text-sm cursor-pointer select-none outline-none transition-colors duration-75 `;

  if (item.disabled) {
    itemClass += `opacity-40 cursor-not-allowed text-ink-light `;
  } else if (item.destructive) {
    itemClass += `text-danger-text `;
    if (highlighted || submenuOpen) itemClass += `bg-danger/10 `;
  } else {
    itemClass += `text-ink-light `;
    if (highlighted || submenuOpen) itemClass += `bg-[var(--planner-overlay-hover-bg)] `;
  }

  return (
    <div
      id={id}
      data-index={index}
      role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={item.checked}
      aria-disabled={item.disabled}
      className={`ui-context-menu-item relative z-10 ${itemClass}`}
      onClick={(e) => {
        e.stopPropagation();
        onActivate();
      }}
      onMouseEnter={item.disabled ? undefined : (e) => aim.enterItem(index, e)}
      onMouseMove={item.disabled ? undefined : (e) => aim.moveOverItem(index, e)}
      onMouseLeave={aim.leaveItem}
    >
      <div className="ui-context-menu-item-content flex min-w-0 items-center gap-2" style={item.depth ? { paddingLeft: item.depth * 12 } : undefined}>
        {hasIcons && (
          <span className="ui-context-menu-item-icon flex h-4 w-4 shrink-0 items-center justify-center">
            {item.icon}
          </span>
        )}
        <span className="ui-context-menu-item-label truncate">{item.label}</span>
      </div>
      {item.shortcut && (
        <span className="ui-context-menu-item-shortcut ml-4 shrink-0 text-xs text-ink-light">
          {item.shortcut}
        </span>
      )}
      {item.checked !== undefined && (
        <Check size={14} aria-hidden="true" className={`ml-2 shrink-0 ${item.checked ? '' : 'invisible'}`} />
      )}
      {opensChild(item) && (
        <ChevronRight size={14} className="ui-context-menu-item-chevron text-ink-light ml-2" />
      )}
    </div>
  );
}
