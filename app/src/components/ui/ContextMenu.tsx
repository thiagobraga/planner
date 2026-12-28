import { useEffect, useId, useRef, useState, KeyboardEvent, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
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
import { ContextMenuRow, opensChild } from './ContextMenuRow';

function isNavigableItem(item: ContextMenuItem): boolean {
  return item.type === 'item' && !item.disabled;
}

function keepValidHighlight(items: ContextMenuItem[], current: number): number {
  return items[current] && isNavigableItem(items[current]) ? current : items.findIndex(isNavigableItem);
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

  useLayoutEffect(() => {
    setHighlightedIndex((current) => keepValidHighlight(items, current));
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
        className={`ui-context-menu-panel fixed z-50 flex flex-col min-w-45 rounded-md border border-border bg-(--planner-overlay-bg,var(--color-cream)) shadow-medium pointer-events-auto ${
          isRoot ? 'max-h-[calc(100dvh-16px)]' : 'max-h-[min(336px,calc((100dvh_-_16px)*0.8))]'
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
        <div className="ui-context-menu-scroll min-h-0 overflow-y-auto overscroll-contain py-1">
          {items.map((item, index) => (
            <ContextMenuRow
              key={`row-${index}`}
              item={item}
              id={`${panelId}-${index}`}
              index={index}
              hasIcons={hasIcons}
              highlighted={highlightedIndex === index}
              submenuOpen={openSubmenuIndex === index}
              aim={aim}
              onActivate={() => {
                if (item.type !== 'item' || item.disabled) return;
                if (opensChild(item)) {
                  setActivePath([...activePath.slice(0, level), index]);
                } else {
                  item.onClick?.();
                  onClose();
                }
              }}
            />
          ))}
        </div>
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
    const parent = parentRef.current;
    const scroller = parent?.querySelector('.ui-context-menu-scroll');
    const itemEl = parent?.querySelector(`[data-index="${itemIndex}"]`);
    if (!scroller || !itemEl) return;

    const place = () => {
      const rect = itemEl.getBoundingClientRect();
      const visible = scroller.getBoundingClientRect();
      const top = Math.min(Math.max(rect.top, visible.top), visible.bottom - rect.height);
      setPosition({ x: rect.right - 4, y: top - 4 });
    };
    place();
    scroller.addEventListener('scroll', place);
    return () => scroller.removeEventListener('scroll', place);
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
