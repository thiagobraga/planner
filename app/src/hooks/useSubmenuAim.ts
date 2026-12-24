import { useLayoutEffect, useRef, type MouseEvent, type RefObject } from 'react';

const REST_MS = 200;
const TOLERANCE_PX = 5;
// The triangle starts a few moves back, so one vertical step in a diagonal does not count as turning away.
const TRAIL_LENGTH = 3;

interface Point {
  x: number;
  y: number;
}

interface AimOrigin {
  index: number;
  /** Last pointer positions on the open item, oldest first. */
  trail: Point[];
  /** Shortest distance to the child reached since the pointer left the open item. */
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
function distanceWhenAiming(child: DOMRect, { trail: [apex], closest }: AimOrigin, pointer: Point): number | null {
  const isRightward = apex.x < child.left;
  if (!isRightward && apex.x <= child.right) return null;

  const direction = isRightward ? 1 : -1;
  const nearX = isRightward ? child.left : child.right;
  const distance = Math.max(0, (nearX - pointer.x) * direction);
  if (distance > closest + TOLERANCE_PX) return null;

  // Capped because the child overlaps the menu: the pointer can pass its near side and still be on an item.
  const progress = Math.min(1, (pointer.x - apex.x) / (nearX - apex.x));
  if (progress < 0) return null;

  const top = apex.y + (child.top - apex.y) * progress;
  const bottom = apex.y + (child.bottom - apex.y) * progress;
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
    const trail = originRef.current?.index === index ? originRef.current.trail : [];
    originRef.current = { index, trail: [...trail, point].slice(-TRAIL_LENGTH), closest: Infinity };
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
