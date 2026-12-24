import type { Dispatch, MouseEvent, ReactNode, RefObject, SetStateAction } from 'react';

export interface ContextMenuItem {
  type: 'item' | 'separator' | 'header';
  label?: ReactNode;
  icon?: ReactNode;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  destructive?: boolean;
  /** Nesting level drawn as left indent, for tree-shaped lists. */
  depth?: number;
  onClick?: () => void;
  submenu?: ContextMenuItem[];
  /** Free-form content shown beside the item, like a submenu; `close` dismisses the whole menu. */
  panel?: (close: () => void) => ReactNode;
}

export interface ContextMenuProps {
  items: ContextMenuItem[];
  position: { x: number; y: number };
  onClose: () => void;
  onSuperseded?: () => void;
  /** Draws the pointer toward the click origin; defaults to true. */
  caret?: boolean;
  /** Hangs the root panel from position.x leftward when 'end'; defaults to 'start'. */
  align?: 'start' | 'end';
}

export interface ContextMenuRootProps {
  items: ContextMenuItem[];
  position: { x: number; y: number };
  onClose: () => void;
  onSuperseded?: () => void;
  caret: boolean;
  align: 'start' | 'end';
}

export interface MenuPanelProps {
  items: ContextMenuItem[];
  position: { x: number; y: number };
  level: number;
  activePath: number[];
  setActivePath: Dispatch<SetStateAction<number[]>>;
  onClose: () => void;
  isRoot?: boolean;
  caret?: boolean;
  align?: 'start' | 'end';
}

export interface SubMenuWrapperProps {
  parentItem: ContextMenuItem;
  parentRef: RefObject<HTMLDivElement | null>;
  itemIndex: number;
  level: number;
  activePath: number[];
  setActivePath: Dispatch<SetStateAction<number[]>>;
  onClose: () => void;
}

export interface InlinePanelProps {
  position: { x: number; y: number };
  children: ReactNode;
}

export interface ContextMenuRowProps {
  item: ContextMenuItem;
  id: string;
  index: number;
  hasIcons: boolean;
  highlighted: boolean;
  submenuOpen: boolean;
  aim: {
    enterItem: (index: number, event: MouseEvent) => void;
    moveOverItem: (index: number, event: MouseEvent) => void;
    leaveItem: () => void;
  };
  onActivate: () => void;
}
