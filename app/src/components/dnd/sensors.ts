import { MouseSensor, TouchSensor, KeyboardSensor } from '@dnd-kit/core';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  TouchEvent as ReactTouchEvent,
} from 'react';

/**
 * Marks a subtree as never initiating a pointer drag. Put it on checkboxes,
 * inputs, menus, task controls and habit day cells - anything whose own press
 * gesture would otherwise be swallowed by the row's drag.
 */
export const NO_DRAG_ATTR = 'data-no-drag';

/** Marks the element that starts a keyboard drag. */
export const DRAG_HANDLE_ATTR = 'data-drag-handle';

function isWithin(target: EventTarget | null, attr: string): boolean {
  return target instanceof HTMLElement && target.closest(`[${attr}]`) !== null;
}

/**
 * Press-and-move mouse drag.
 *
 * Distance-based, not delay-based: a drag only activates once the pointer has
 * actually travelled PRESS_ACTIVATION.distance while pressed, however long the
 * press is held. A stationary press never activates, so it never competes with
 * the row's own click and double-click handling (a delay-based mouse
 * constraint made every slow click start a real drag, and dnd-kit then
 * swallowed the click that would have selected the row).
 */
export class PlannerMouseSensor extends MouseSensor {
  static activators = [
    {
      eventName: 'onMouseDown' as const,
      handler: ({ nativeEvent: event }: ReactMouseEvent) => {
        // Only the primary button drags; right-click opens context menus.
        if (event.button !== 0) return false;
        if (isWithin(event.target, NO_DRAG_ATTR)) return false;
        return true;
      },
    },
  ];
}

/**
 * Press-and-hold touch drag.
 *
 * A quick swipe still scrolls the page, a tap still selects, and holding a row
 * for TOUCH_HOLD_ACTIVATION.delay picks it up. Moving more than the tolerance
 * before the hold completes cancels the pending drag so scrolling wins. Touch
 * events (not pointer events) are used because a pointer-event sequence is
 * cancelled by the browser as soon as it starts panning, and the hold would
 * need `touch-action: none` on every row to survive that.
 */
export class PlannerTouchSensor extends TouchSensor {
  static activators = [
    {
      eventName: 'onTouchStart' as const,
      handler: ({ nativeEvent: event }: ReactTouchEvent) => {
        if (event.touches.length !== 1) return false;
        if (isWithin(event.target, NO_DRAG_ATTR)) return false;
        return true;
      },
    },
  ];
}

/**
 * Keyboard drag, startable from task row or handle.
 */
export class PlannerKeyboardSensor extends KeyboardSensor {
  static activators = [
    {
      eventName: 'onKeyDown' as const,
      handler: ({ nativeEvent: event }: ReactKeyboardEvent) => {
        if (event.key !== ' ' && event.key !== 'Enter') return false;
        return isWithin(event.target, DRAG_HANDLE_ATTR);
      },
    },
  ];
}

/** Distance-based activation for mouse drags. */
export const PRESS_ACTIVATION = { distance: 6 } as const;

/** Hold-to-pick-up activation for touch drags. */
export const TOUCH_HOLD_ACTIVATION = { delay: 250, tolerance: 8 } as const;
