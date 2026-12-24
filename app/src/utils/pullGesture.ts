import { TOUCH_HOLD_ACTIVATION } from '../components/dnd/sensors';

export type PullState =
  | { phase: 'idle' }
  | { phase: 'tracking'; startX: number; startY: number; startedAt: number }
  | { phase: 'pulling'; startY: number; distance: number }
  | { phase: 'refreshing' }
  | { phase: 'failed' };

export interface FingerPoint {
  x: number;
  y: number;
  at: number;
}

export const IDLE: PullState = { phase: 'idle' };

/** Indicator travel, in px, from which letting go refreshes. */
export const PULL_THRESHOLD = 64;
const MAX_DISTANCE = 96;
const RESISTANCE = 0.5;

export function isArmed(state: PullState): boolean {
  return state.phase === 'pulling' && state.distance >= PULL_THRESHOLD;
}

export function startPull(state: PullState, { x, y, at }: FingerPoint): PullState {
  if (state.phase !== 'idle') return state;
  return { phase: 'tracking', startX: x, startY: y, startedAt: at };
}

function pull(startY: number, y: number): PullState {
  const distance = Math.min(Math.max(y - startY, 0) * RESISTANCE, MAX_DISTANCE);
  return { phase: 'pulling', startY, distance };
}

/**
 * Shares its limits with the touch drag of dnd-kit, so one touch is never both:
 * past the tolerance the drag gives up, after the delay the pull does.
 */
export function movePull(state: PullState, { x, y, at }: FingerPoint): PullState {
  if (state.phase === 'pulling') return pull(state.startY, y);
  if (state.phase !== 'tracking') return state;

  const { delay, tolerance } = TOUCH_HOLD_ACTIVATION;
  const down = y - state.startY;
  const sideways = Math.abs(x - state.startX);
  const isElsewhere = down < -tolerance || (sideways > tolerance && sideways >= down);
  if (isElsewhere || at - state.startedAt >= delay) return IDLE;
  return down > tolerance ? pull(state.startY, y) : state;
}

export function releasePull(state: PullState): PullState {
  return isArmed(state) ? { phase: 'refreshing' } : cancelPull(state);
}

export function cancelPull(state: PullState): PullState {
  return state.phase === 'tracking' || state.phase === 'pulling' ? IDLE : state;
}
