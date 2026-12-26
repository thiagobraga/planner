import { describe, it, expect } from 'vitest';
import {
  PlannerMouseSensor,
  PlannerTouchSensor,
  NO_DRAG_ATTR,
  PRESS_ACTIVATION,
  TOUCH_HOLD_ACTIVATION,
} from '../sensors';

const mouse = PlannerMouseSensor.activators[0].handler;
const touch = PlannerTouchSensor.activators[0].handler;

const mouseEvent = (target: Element, button = 0) => mouse({ nativeEvent: { button, target } } as never);
const touchEvent = (target: Element, touches = 1) =>
  touch({ nativeEvent: { target, touches: { length: touches } } } as never);

function elementWithAttr(attr: string): HTMLElement {
  const wrapper = document.createElement('div');
  const inner = document.createElement('span');
  inner.setAttribute(attr, '');
  wrapper.appendChild(inner);
  return inner;
}

function iconInside(attr: string): SVGElement {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  elementWithAttr(attr).appendChild(icon);
  return icon;
}

describe('PlannerMouseSensor activator', () => {
  it('starts a drag from anywhere on the row', () => {
    expect(mouseEvent(document.createElement('div'))).toBe(true);
  });

  it('rejects a non-left button (right-click opens the context menu instead)', () => {
    expect(mouseEvent(document.createElement('div'), 2)).toBe(false);
  });

  it('rejects a press inside a data-no-drag subtree', () => {
    expect(mouseEvent(elementWithAttr(NO_DRAG_ATTR))).toBe(false);
  });

  it('rejects a press on an icon inside a data-no-drag subtree', () => {
    expect(mouseEvent(iconInside(NO_DRAG_ATTR))).toBe(false);
  });

  it('activates by distance, never by time, so a held click does not drag', () => {
    expect(PRESS_ACTIVATION).toHaveProperty('distance');
    expect(PRESS_ACTIVATION).not.toHaveProperty('delay');
  });
});

describe('PlannerTouchSensor activator', () => {
  it('starts a hold from anywhere on the row', () => {
    expect(touchEvent(document.createElement('div'))).toBe(true);
  });

  it('ignores multi-finger gestures (pinch, two-finger scroll)', () => {
    expect(touchEvent(document.createElement('div'), 2)).toBe(false);
  });

  it('rejects a touch inside a data-no-drag subtree', () => {
    expect(touchEvent(elementWithAttr(NO_DRAG_ATTR))).toBe(false);
  });

  it('rejects a touch on an icon inside a data-no-drag subtree', () => {
    expect(touchEvent(iconInside(NO_DRAG_ATTR))).toBe(false);
  });

  it('needs a hold, and cancels when the finger moves first so scrolling still works', () => {
    expect(TOUCH_HOLD_ACTIVATION.delay).toBeGreaterThanOrEqual(200);
    expect(TOUCH_HOLD_ACTIVATION.tolerance).toBeGreaterThan(0);
  });
});
