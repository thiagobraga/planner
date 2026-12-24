import React, { useEffect, useId, useRef, useState, KeyboardEvent, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronRight } from 'lucide-react';
import type {
  ContextMenuItem,
  ContextMenuProps,
  ContextMenuRootProps,
  MenuPanelProps,
  SubMenuWrapperProps,
} from '../../types/contextMenu';
import { useOutsidePress } from '../../hooks/useOutsidePress';
import { useExclusiveMenu } from '../../hooks/useExclusiveMenu';
import { useSubmenuAim } from '../../hooks/useSubmenuAim';
import { ContextMenuInlinePanel } from './ContextMenuInlinePanel';

function opensChild(item: ContextMenuItem): boolean {
  return Boolean(item.panel || (item.submenu && item.submenu.length > 0));
}

function isNavigableItem(item: ContextMenuItem): boolean {
  return item.type === 'item' && !item.disabled;
}

export function ContextMenu({ items, position, onClose, onSuperseded, caret = true, align = 'start' }: ContextMenuProps) {
  // A context menu is just the root level of a nested menu structure
  return (
    <ContextMenuRoot items={items} position={position} onClose={onClose} onSuperseded={onSuperseded} caret={caret} align={align} />
  );
}

function ContextMenuRoot({ items, position, onClose, onSuperseded, caret, align }: ContextMenuRootProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [activePath, setActivePath] = useState<number[]>([]);

  useOutsidePress(rootRef, onClose);
  useExclusiveMenu(true, onSuperseded ?? onClose);

  // Handle keyboard navigation at the root level
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Tab' && (e.target as HTMLElement).closest('[role="menu"]')) {
      // An open inline panel is reached with Tab; only a plain menu closes.
      const control = rootRef.current?.querySelector<HTMLElement>(
        '.ui-context-menu-inline-panel :is(input, button, select, textarea, [tabindex]):not(:disabled)',
      );
      if (control && !e.shiftKey) {
        e.preventDefault();
        control.focus();
      } else {
        onClose();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      e.preventDefault();
      if (activePath.length > 0) {
        // If in a submenu, go back one level
        setActivePath((prev) => prev.slice(0, -1));
      } else {
        onClose();
      }
    }
  };

  return createPortal(
    <div
      ref={rootRef}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className="ui-context-menu-root fixed inset-0 z-50 pointer-events-none"
      style={{ outline: 'none' }} // Remove focus outline on the wrapper
    >
      <MenuPanel
        items={items}
        position={position}
        level={0}
        activePath={activePath}
        setActivePath={setActivePath}
        onClose={onClose}
        isRoot={true}
        caret={caret}
        align={align}
      />
    </div>,
    document.querySelector('.app-shell') ?? document.body
  );
}

function MenuPanel({
  items,
  position,
  level,
  activePath,
  setActivePath,
  onClose,
  isRoot,
  caret,
  align = 'start',
}: MenuPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const [coords, setCoords] = useState({ top: position.y, left: position.x, caretLeft: 14, caretDown: false });

  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);

  // Find first non-disabled item on mount
  useLayoutEffect(() => {
    const firstActive = items.findIndex(isNavigableItem);
    setHighlightedIndex(firstActive >= 0 ? firstActive : -1);
  }, [items]);

  // Viewport-aware positioning
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const fit = () => {
      const rect = panel.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const padding = 8;
      const bottom = document.documentElement.clientHeight - padding;
      const gap = isRoot && caret ? 8 : 0;

      let top = position.y + gap;
      let left = isRoot && align === 'end' ? position.x - rect.width : position.x;
      if (left + rect.width > vw - padding) {
        left = isRoot ? vw - rect.width - padding : position.x - rect.width - 180;
      }
      if (top + rect.height > bottom) {
        const above = position.y - rect.height - gap;
        top = isRoot && above >= padding ? above : bottom - rect.height;
      }
      left = Math.max(padding, left);
      top = Math.max(padding, top);
      const caretLeft = Math.min(Math.max(position.x - left, 14), rect.width - 14);
      const caretDown = position.y > top + rect.height / 2;
      setCoords({ top, left, caretLeft, caretDown });
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [position, isRoot, caret, align, items.length]);

  // If we are not the active panel (because a submenu is open), we shouldn't steal keyboard events
  const isActivePanel = activePath.length === level;

  // Track the submenu that is currently open (if any)
  const openSubmenuIndex = activePath[level];
  const activeItem = items[openSubmenuIndex];
  const hasSubmenu = activeItem?.type === 'item' && opensChild(activeItem);
  const hasIcons = items.some((item) => item.type === 'item' && Boolean(item.icon));

  // Keep the highlighted index synced with the open submenu
  useEffect(() => {
    if (openSubmenuIndex !== undefined) {
      setHighlightedIndex(openSubmenuIndex);
    }
  }, [openSubmenuIndex]);

  const aim = useSubmenuAim({
    panelRef,
    openIndex: openSubmenuIndex,
    onSwitch: (index) => {
      setHighlightedIndex(index);
      const path = opensChild(items[index]) ? [index] : [];
      setActivePath((prev) => [...prev.slice(0, level), ...path]);
    },
  });

  const handleKeyDown = (e: KeyboardEvent) => {
    if (!isActivePanel) return;

    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault();
        const step = e.key === 'ArrowDown' ? 1 : -1;
        let next = highlightedIndex + step;
        while (items[next] && !isNavigableItem(items[next])) next += step;
        if (!items[next]) break;
        setHighlightedIndex(next);
        panelRef.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView?.({ block: 'nearest' });
        break;
      }
      case 'ArrowRight':
        e.preventDefault();
        if (highlightedIndex >= 0) {
          const item = items[highlightedIndex];
          if (item.type === 'item' && opensChild(item) && !item.disabled) {
            setActivePath([...activePath, highlightedIndex]);
          }
        }
        break;
      case 'ArrowLeft':
        e.preventDefault();
        if (!isRoot) {
          setActivePath(activePath.slice(0, -1));
        }
        break;
      case 'Enter':
        e.preventDefault();
        if (highlightedIndex >= 0) {
          const item = items[highlightedIndex];
          if (item.type === 'item' && !item.disabled) {
            if (opensChild(item)) {
              setActivePath([...activePath, highlightedIndex]);
            } else {
              item.onClick?.();
              onClose();
            }
          }
        }
        break;
    }
  };

  // Focus this panel when it becomes the active panel
  useEffect(() => {
    if (isActivePanel && panelRef.current) {
      panelRef.current.focus();
    }
  }, [isActivePanel]);

  return (
    <>
      <div
        ref={panelRef}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        onMouseLeave={aim.leavePanel}
        className={`ui-context-menu-panel fixed z-50 min-w-45 rounded-md border border-border bg-(--planner-overlay-bg,var(--color-cream)) py-1 shadow-medium pointer-events-auto ${
          isRoot ? '' : 'max-h-[min(336px,calc((100dvh_-_16px)*0.8))] overflow-y-auto overscroll-contain'
        }`}
        style={{ top: coords.top, left: coords.left, outline: 'none' }}
        role="menu"
        aria-activedescendant={isActivePanel && highlightedIndex >= 0 ? `${panelId}-${highlightedIndex}` : undefined}
      >
        {isRoot && caret && (
          <div
            aria-hidden="true"
            className={`ui-context-menu-caret absolute z-0 w-3 h-3 rotate-45 border-border ${coords.caretDown ? 'border-b border-r' : 'border-t border-l'}`}
            style={{
              left: coords.caretLeft - 6,
              top: coords.caretDown ? undefined : '-6px',
              bottom: coords.caretDown ? '-6px' : undefined,
              backgroundColor: 'var(--planner-overlay-bg, var(--color-cream))',
            }}
          />
        )}
        {items.map((item, index) => {
          if (item.type === 'separator') {
            return (
              <div
                key={`sep-${index}`}
                role="separator"
                className="ui-context-menu-separator relative z-10 h-px bg-border my-1 mx-3"
              />
            );
          }

          if (item.type === 'header') {
            return (
              <div
                key={`header-${index}`}
                role="presentation"
                className="ui-context-menu-header relative z-10 flex items-center px-3 mx-1 text-sm text-ink-light select-none"
              >
                {item.label}
              </div>
            );
          }

          const isHighlighted = highlightedIndex === index;
          const isSubmenuOpen = openSubmenuIndex === index;

          let itemClass = `flex items-center justify-between h-6 px-3 mx-1 rounded-xs text-sm cursor-pointer select-none outline-none transition-colors duration-75 `;

          if (item.disabled) {
            itemClass += `opacity-40 cursor-not-allowed text-ink-light `;
          } else if (item.destructive) {
            itemClass += `text-danger-text `;
            if (isHighlighted || isSubmenuOpen) itemClass += `bg-danger/10 `;
          } else {
            itemClass += `text-ink-light `;
            if (isHighlighted || isSubmenuOpen) itemClass += `bg-[var(--planner-overlay-hover-bg)] `;
          }

          return (
            <div
              key={`item-${index}`}
              id={`${panelId}-${index}`}
              data-index={index}
              role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={item.checked}
              aria-disabled={item.disabled}
              className={`ui-context-menu-item relative z-10 ${itemClass}`}
              onClick={(e) => {
                e.stopPropagation();
                if (item.disabled) return;

                if (opensChild(item)) {
                  setActivePath([...activePath.slice(0, level), index]);
                } else {
                  item.onClick?.();
                  onClose();
                }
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
        })}
      </div>

      {/* Recursively render submenu if active */}
      {hasSubmenu && (
        <SubMenuWrapper
          key={openSubmenuIndex}
          parentItem={activeItem}
          parentRef={panelRef}
          itemIndex={openSubmenuIndex}
          level={level + 1}
          activePath={activePath}
          setActivePath={setActivePath}
          onClose={onClose}
        />
      )}
    </>
  );
}

function SubMenuWrapper({
  parentItem,
  parentRef,
  itemIndex,
  level,
  activePath,
  setActivePath,
  onClose,
}: SubMenuWrapperProps) {
  // We need to position the submenu relative to the parent item
  const [position, setPosition] = useState({ x: -9999, y: -9999 });

  useLayoutEffect(() => {
    if (!parentRef.current) return;

    const itemEl = parentRef.current.querySelector(`[data-index="${itemIndex}"]`);

    if (itemEl) {
      const rect = itemEl.getBoundingClientRect();
      setPosition({
        x: rect.right - 4, // slight overlap
        y: rect.top - 4,   // align with top of item
      });
    } else {
      // Fallback
      const rect = parentRef.current.getBoundingClientRect();
      setPosition({ x: rect.right, y: rect.top });
    }
  }, [itemIndex, parentRef]);

  if (parentItem.panel) {
    return <ContextMenuInlinePanel position={position}>{parentItem.panel(onClose)}</ContextMenuInlinePanel>;
  }

  if (!parentItem.submenu) return null;

  return (
    <MenuPanel
      items={parentItem.submenu}
      position={position}
      level={level}
      activePath={activePath}
      setActivePath={setActivePath}
      onClose={onClose}
    />
  );
}
