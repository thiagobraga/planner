import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { ContextMenu } from '../ui/ContextMenu';

const REST_MS = 200;
const TO_THE_RIGHT = new DOMRect(180, 8, 200, 300);
const TO_THE_LEFT = new DOMRect(-180, 8, 200, 300);
const TALL = new DOMRect(180, 8, 280, 490);

const onEdit = vi.fn();
const onClose = vi.fn();

const items = [
  { type: 'item' as const, label: 'Move to', submenu: [
    { type: 'item' as const, label: 'Inbox' },
    { type: 'item' as const, label: 'Projects', submenu: [{ type: 'item' as const, label: 'Garden' }] },
    { type: 'item' as const, label: 'Archive' },
  ] },
  { type: 'item' as const, label: 'Edit', onClick: onEdit },
  { type: 'item' as const, label: 'Priority', submenu: [{ type: 'item' as const, label: 'High' }] },
  { type: 'separator' as const },
  { type: 'header' as const, label: 'More' },
  { type: 'item' as const, label: 'Share', disabled: true },
  { type: 'item' as const, label: 'Set date', panel: () => <button type="button">Tomorrow</button> },
];

const item = (label: string) => screen.getByRole('menuitem', { name: label });
const isOpen = (childLabel: string) => screen.queryByText(childLabel) !== null;
const isHighlighted = (label: string) => item(label).className.includes('--planner-overlay-hover-bg');
const panelOf = (childLabel: string) =>
  screen.getByText(childLabel).closest<HTMLElement>('[role="menu"], .ui-context-menu-inline-panel')!;
const placeChild = (childLabel: string, rect: DOMRect) =>
  vi.spyOn(panelOf(childLabel), 'getBoundingClientRect').mockReturnValue(rect);
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

let hovered: Element | null;

/** Fires what a browser fires when the pointer moves to a point over `target`. */
function movePointer(target: Element, x: number, y: number) {
  const point = { clientX: x, clientY: y };
  if (target !== hovered) {
    if (hovered) fireEvent.mouseOut(hovered, { ...point, relatedTarget: target });
    fireEvent.mouseOver(target, { ...point, relatedTarget: hovered });
    hovered = target;
  }
  fireEvent.mouseMove(target, point);
}

function openMoveTo(childRect = TO_THE_RIGHT) {
  const view = render(<ContextMenu items={items} position={{ x: 10, y: 10 }} onClose={onClose} />);
  movePointer(item('Move to'), 60, 12);
  placeChild('Inbox', childRect);
  for (const y of [4, 8, 12]) movePointer(item('Move to'), 100, y);
  return view;
}

beforeEach(() => {
  vi.useFakeTimers();
  hovered = null;
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('ContextMenu aiming at an open child', () => {
  it('keeps the submenu and its highlight while the pointer crosses other items toward it', () => {
    openMoveTo();

    movePointer(item('Edit'), 115, 30);
    movePointer(item('Priority'), 140, 54);
    movePointer(panelOf('Inbox'), 182, 80);

    expect(isOpen('Inbox')).toBe(true);
    expect(isHighlighted('Move to')).toBe(true);
    expect(isHighlighted('Edit')).toBe(false);
    expect(isHighlighted('Priority')).toBe(false);
  });

  it('keeps an inline panel open while the pointer crosses other items toward it', () => {
    render(<ContextMenu items={items} position={{ x: 10, y: 10 }} onClose={onClose} />);
    movePointer(item('Set date'), 100, 150);
    placeChild('Tomorrow', TO_THE_RIGHT);

    movePointer(item('Priority'), 120, 130);

    expect(isOpen('Tomorrow')).toBe(true);
  });

  it('keeps a submenu that opened to the left', () => {
    openMoveTo(TO_THE_LEFT);

    movePointer(item('Edit'), 85, 30);

    expect(isOpen('Inbox')).toBe(true);
  });

  it('keeps a second-level submenu', () => {
    openMoveTo();
    movePointer(item('Projects'), 280, 40);
    placeChild('Garden', new DOMRect(380, 36, 200, 300));

    movePointer(item('Archive'), 300, 60);

    expect(isOpen('Garden')).toBe(true);
  });

  it('tolerates a pixel of jitter away from the submenu', () => {
    openMoveTo();

    movePointer(item('Edit'), 120, 30);
    movePointer(item('Edit'), 119, 31);

    expect(isOpen('Inbox')).toBe(true);
  });

  it('switches after the pointer rests on another item', () => {
    openMoveTo();
    movePointer(item('Priority'), 140, 54);

    wait(REST_MS - 1);
    expect(isOpen('Inbox')).toBe(true);
    wait(1);

    expect(isOpen('Inbox')).toBe(false);
    expect(isOpen('High')).toBe(true);
    expect(isHighlighted('Priority')).toBe(true);
  });

  it('restarts the wait on every move that still aims', () => {
    openMoveTo();
    for (let x = 110; x <= 160; x += 10) {
      movePointer(item('Edit'), x, 30);
      wait(REST_MS - 50);
    }
    expect(isOpen('Inbox')).toBe(true);

    wait(50);
    expect(isOpen('Inbox')).toBe(false);
  });
});

describe('ContextMenu not aiming at the open child', () => {
  it.each([
    ['straight down', 100],
    ['down and away', 98],
  ])('switches on the first item reached moving %s beside a tall child', (_, x) => {
    openMoveTo(TALL);
    for (const y of [14, 18, 22]) movePointer(item('Move to'), 100, y);

    movePointer(item('Edit'), x, 26);

    expect(isOpen('Inbox')).toBe(false);
  });

  it('keeps the child open when a diagonal crosses the item edge with a vertical step', () => {
    openMoveTo(TALL);
    movePointer(item('Move to'), 102, 18);
    movePointer(item('Move to'), 104, 22);

    movePointer(item('Edit'), 104, 26);

    expect(isOpen('Inbox')).toBe(true);
  });

  it('switches at once when the pointer goes straight down', () => {
    openMoveTo();

    movePointer(item('Edit'), 100, 36);

    expect(isOpen('Inbox')).toBe(false);
    expect(isHighlighted('Edit')).toBe(true);
  });

  it('switches at once when the pointer goes straight down right beside the submenu', () => {
    openMoveTo();
    for (const y of [12, 16, 20]) movePointer(item('Move to'), 172, y);

    movePointer(item('Edit'), 172, 36);

    expect(isOpen('Inbox')).toBe(false);
  });

  it('switches at once when the pointer backs away', () => {
    openMoveTo();
    movePointer(item('Priority'), 150, 54);
    expect(isOpen('Inbox')).toBe(true);

    movePointer(item('Priority'), 140, 54);

    expect(isOpen('High')).toBe(true);
  });

  it('switches at once when the pointer comes back from the child', () => {
    openMoveTo();
    movePointer(panelOf('Inbox'), 182, 60);

    movePointer(item('Priority'), 170, 60);

    expect(isOpen('High')).toBe(true);
  });

  it('leaves the highlight to the keyboard when the pointer moves within an item', () => {
    render(<ContextMenu items={items} position={{ x: 10, y: 10 }} onClose={onClose} />);
    movePointer(item('Edit'), 100, 36);
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });

    movePointer(item('Edit'), 104, 36);

    expect(isHighlighted('Priority')).toBe(true);
    expect(isHighlighted('Edit')).toBe(false);
  });
});

describe('ContextMenu during the wait', () => {
  it.each([
    ['the submenu', () => panelOf('Inbox')],
    ['a separator', () => screen.getByRole('separator')],
    ['a header', () => screen.getByText('More')],
    ['a disabled item', () => item('Share')],
    ['the page', () => document.body],
  ])('never switches once the pointer reaches %s', (_, target) => {
    openMoveTo();
    movePointer(item('Priority'), 140, 54);

    movePointer(target(), 182, 90);
    wait(REST_MS * 5);

    expect(isOpen('Inbox')).toBe(true);
    expect(isOpen('High')).toBe(false);
  });

  it('never switches after the keyboard closes the submenu', () => {
    openMoveTo();
    movePointer(item('Priority'), 140, 54);

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    wait(REST_MS * 5);

    expect(isOpen('Inbox')).toBe(false);
    expect(isOpen('High')).toBe(false);
  });

  it('drops the pending switch when the menu unmounts', () => {
    const { unmount } = openMoveTo();
    movePointer(item('Priority'), 140, 54);
    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });

  it('runs a clicked item at once', () => {
    openMoveTo();
    movePointer(item('Edit'), 115, 30);
    expect(isOpen('Inbox')).toBe(true);

    fireEvent.click(item('Edit'));

    expect(onEdit).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('opens a clicked submenu at once', () => {
    openMoveTo();
    movePointer(item('Priority'), 140, 54);
    expect(isOpen('Inbox')).toBe(true);

    fireEvent.click(item('Priority'));

    expect(isOpen('High')).toBe(true);
    expect(isOpen('Inbox')).toBe(false);
  });
});
