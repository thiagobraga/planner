import { useLayoutEffect, useRef, type MouseEvent, type RefObject } from 'react';

const REST_MS = 200;
const TOLERANCE_PX = 5;
const MAX_APEX_SHIFT_RATIO = 0.05;

interface Point {
  x: number;
  y: number;
}

interface AimOrigin extends Point {
  index: number;
  /** Shortest distance to the child reached since the pointer left this point. */
  closest: number;
}

interface SubmenuAimOptions {
  panelRef: RefObject<HTMLElement | null>;
  openIndex: number | undefined;
  onSwitch: (index: number) => void;
}

const pointOf = (event: MouseEvent): Point => ({ x: event.clientX, y: event.clientY });

/**
 * Horizontal distance left to the child, or null when the pointer is not heading there:
 * outside the triangle from the origin to the child's near side, or backing away from it.
 */
function distanceWhenAiming(child: DOMRect, origin: AimOrigin, pointer: Point): number | null {
  const isRightward = origin.x <= child.left;
  if (!isRightward && origin.x < child.right) return null;

  const direction = isRightward ? 1 : -1;
  const nearX = isRightward ? child.left : child.right;
  const distance = Math.max(0, (nearX - pointer.x) * direction);
  if (distance > origin.closest + TOLERANCE_PX) return null;

  // Scaled down beside the child, where a fixed shift would widen the triangle enough to cover a straight-down move.
  const apexShift = Math.min(TOLERANCE_PX, Math.abs(nearX - origin.x) * MAX_APEX_SHIFT_RATIO);
  const apexX = origin.x - apexShift * direction;
  // Capped because the child overlaps the menu: the pointer can pass its near side and still be on an item.
  const progress = Math.min(1, (pointer.x - apexX) / (nearX - apexX));
  if (progress < 0) return null;

  const top = origin.y + (child.top - origin.y) * progress;
  const bottom = origin.y + (child.bottom - origin.y) * progress;
  return pointer.y >= top && pointer.y <= bottom ? distance : null;
}

/** Keeps a menu item's child open while the mouse crosses sibling items on its way to it. */
export function useSubmenuAim({ panelRef, openIndex, onSwitch }: SubmenuAimOptions) {
  const originRef = useRef<AimOrigin | null>(null);
  const restTimerRef = useRef<number | null>(null);

  const cancelSwitch = () => {
    if (restTimerRef.current !== null) window.clearTimeout(restTimerRef.current);
    restTimerRef.current = null;
  };

  const recordOrigin = (index: number, point: Point) => {
    originRef.current = { index, ...point, closest: Infinity };
  };

  const switchTo = (index: number, point: Point) => {
    cancelSwitch();
    recordOrigin(index, point);
    onSwitch(index);
  };

  const isAiming = (index: number, point: Point): boolean => {
    const origin = originRef.current;
    const child = panelRef.current?.nextElementSibling;
    if (!child || !origin || origin.index !== openIndex || index === openIndex) return false;
    const distance = distanceWhenAiming(child.getBoundingClientRect(), origin, point);
    if (distance === null) return false;
    origin.closest = Math.min(origin.closest, distance);
    return true;
  };

  const switchUnlessAiming = (index: number, point: Point) => {
    if (!isAiming(index, point)) {
      switchTo(index, point);
      return;
    }
    cancelSwitch();
    restTimerRef.current = window.setTimeout(() => switchTo(index, point), REST_MS);
  };

  useLayoutEffect(() => cancelSwitch, [openIndex]);

  return {
    enterItem: (index: number, event: MouseEvent) => switchUnlessAiming(index, pointOf(event)),
    moveOverItem: (index: number, event: MouseEvent) => {
      if (index === openIndex) recordOrigin(index, pointOf(event));
      else if (restTimerRef.current !== null) switchUnlessAiming(index, pointOf(event));
    },
    leaveItem: cancelSwitch,
    leavePanel: () => { originRef.current = null; },
  };
}
