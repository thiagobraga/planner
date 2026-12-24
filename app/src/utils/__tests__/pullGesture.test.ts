import { describe, expect, it } from 'vitest';
import {
  IDLE,
  PULL_THRESHOLD,
  cancelPull,
  isArmed,
  movePull,
  releasePull,
  startPull,
  type PullState,
} from '../pullGesture';

const START = { x: 100, y: 200, at: 1_000 };

/** One finger from START, `ms` after it touched the screen. */
function finger(dx: number, dy: number, ms = 60) {
  return { x: START.x + dx, y: START.y + dy, at: START.at + ms };
}

function drag(...points: ReturnType<typeof finger>[]): PullState {
  return points.reduce(movePull, startPull(IDLE, START));
}

describe('pullGesture', () => {
  it('waits for a clear direction before it pulls', () => {
    expect(startPull(IDLE, START).phase).toBe('tracking');
    expect(drag(finger(0, 8)).phase).toBe('tracking');
    expect(drag(finger(0, 9)).phase).toBe('pulling');
    expect(drag(finger(12, 30)).phase).toBe('pulling');
  });

  it.each([
    ['sideways', finger(20, 5)],
    ['more sideways than down', finger(20, 15)],
    ['up', finger(0, -12)],
    ['down after the hold that picks a row up', finger(0, 40, 250)],
  ])('gives the rest of the touch away when the finger goes %s', (_name, point) => {
    expect(drag(point)).toEqual(IDLE);
    expect(drag(point, finger(0, 300, 280))).toEqual(IDLE);
  });

  it('moves less than the finger, and never past a limit', () => {
    const near = drag(finger(0, 60));
    const far = drag(finger(0, 2_000));
    const farther = drag(finger(0, 4_000));
    if (near.phase !== 'pulling' || far.phase !== 'pulling') throw new Error('not pulling');
    expect(near.distance).toBeGreaterThan(0);
    expect(near.distance).toBeLessThan(60);
    expect(far.distance).toBeGreaterThan(PULL_THRESHOLD);
    expect(far.distance).toBeLessThan(200);
    expect(farther).toEqual(far);
  });

  it('refreshes when let go at the threshold, not one pixel before', () => {
    const at = (distance: number): PullState => ({ phase: 'pulling', startY: 0, distance });
    expect(isArmed(at(PULL_THRESHOLD))).toBe(true);
    expect(releasePull(at(PULL_THRESHOLD))).toEqual({ phase: 'refreshing' });
    expect(isArmed(at(PULL_THRESHOLD - 1))).toBe(false);
    expect(releasePull(at(PULL_THRESHOLD - 1))).toEqual(IDLE);
  });

  it('can be pushed back up to change one\'s mind', () => {
    expect(releasePull(drag(finger(0, 300)))).toEqual({ phase: 'refreshing' });
    expect(releasePull(drag(finger(0, 300), finger(0, 40, 500)))).toEqual(IDLE);
    expect(drag(finger(0, 300), finger(0, -50, 500))).toMatchObject({ phase: 'pulling', distance: 0 });
  });

  it('ends a touch that never became a pull', () => {
    expect(releasePull(startPull(IDLE, START))).toEqual(IDLE);
    expect(cancelPull(startPull(IDLE, START))).toEqual(IDLE);
    expect(cancelPull(drag(finger(0, 300)))).toEqual(IDLE);
  });

  it.each<PullState>([{ phase: 'refreshing' }, { phase: 'failed' }])('ignores fingers while $phase', (state) => {
    expect(startPull(state, START)).toEqual(state);
    expect(movePull(state, finger(0, 300))).toEqual(state);
    expect(releasePull(state)).toEqual(state);
    expect(cancelPull(state)).toEqual(state);
  });
});
