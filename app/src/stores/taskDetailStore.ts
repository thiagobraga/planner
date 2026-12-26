import { create } from 'zustand';
import { warmTaskDetail } from '../utils/detailPrefetch';
import type { DetailMode, OpenDetailsOptions, TaskDetailState } from '../types/detail';

/**
 * Imperative bridge to the one detail controller in AppShell. The URL
 * (`?task=<id>`) is the open state; this store only mirrors it and remembers
 * where focus returns, so rows, cards and menus can open details without
 * prop drilling through pages.
 */
export const useTaskDetailStore = create<TaskDetailState>(() => ({
  taskId: null,
  navigator: null,
  origin: null,
  focusRequest: 0,
  mode: 'full',
  leaveGuard: null,
}));

export function setDetailMode(mode: DetailMode): void {
  useTaskDetailStore.setState({ mode });
}

// Long enough for a second click to arrive, so a double click opens details
// without first flashing the single-click context menu.
export const OPEN_DELAY_MS = 220;
let pendingOpen: ReturnType<typeof setTimeout> | null = null;
let pendingId: string | null = null;

export function cancelPendingOpen(): void {
  if (pendingOpen) clearTimeout(pendingOpen);
  pendingOpen = null;
  pendingId = null;
}

/** False when an unsaved draft asked to stay and the user agreed. */
export function canLeaveDetails(): boolean {
  return useTaskDetailStore.getState().leaveGuard?.() ?? true;
}

export function openTaskDetails(taskId: string, options: OpenDetailsOptions = {}): void {
  cancelPendingOpen();
  warmTaskDetail(taskId);
  const state = useTaskDetailStore.getState();
  if (!state.navigator) return;
  if (options.mode) setDetailMode(options.mode);
  if (state.taskId === taskId) {
    if (options.focusPanel) useTaskDetailStore.setState({ focusRequest: state.focusRequest + 1 });
    return;
  }
  if (!canLeaveDetails()) return;
  const origin = options.origin ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  useTaskDetailStore.setState({
    // Keep the first row as the place to return to while the user walks subtasks.
    origin: state.taskId && state.origin?.isConnected ? state.origin : origin,
    focusRequest: options.focusPanel ? state.focusRequest + 1 : state.focusRequest,
  });
  state.navigator.open(taskId, state.taskId !== null);
}

/** The open item takes its unsaved description along; leaving another one asks first. */
export function openTaskPage(taskId: string): void {
  cancelPendingOpen();
  warmTaskDetail(taskId);
  const { navigator, taskId: openId } = useTaskDetailStore.getState();
  if (openId && openId !== taskId && !canLeaveDetails()) return;
  navigator?.openPage(taskId);
}

/**
 * Click on a row or card: the first click waits out a possible second one, then
 * runs `onSingle`; a second click on the same item inside the window runs
 * `onDouble` instead. Works for mouse and touch alike (no dblclick event needed).
 */
export function handleRowClick(taskId: string, onSingle: () => void, onDouble: () => void): void {
  if (pendingOpen && pendingId === taskId) {
    cancelPendingOpen();
    onDouble();
    return;
  }
  cancelPendingOpen();
  warmTaskDetail(taskId);
  pendingId = taskId;
  pendingOpen = setTimeout(() => {
    pendingOpen = null;
    pendingId = null;
    onSingle();
  }, OPEN_DELAY_MS);
}

export function closeTaskDetails(options: { restoreFocus?: boolean } = {}): void {
  cancelPendingOpen();
  const state = useTaskDetailStore.getState();
  if (!state.taskId || !state.navigator || !canLeaveDetails()) return;
  const origin = state.origin;
  state.navigator.close();
  useTaskDetailStore.setState({ origin: null });
  if (options.restoreFocus !== false && origin?.isConnected) {
    requestAnimationFrame(() => origin.focus({ preventScroll: true }));
  }
}
