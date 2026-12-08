import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelPendingOpen, OPEN_DELAY_MS, scheduleOpenTaskDetails, useTaskDetailStore } from '../taskDetailStore';
import { warmTaskDetail } from '../../utils/detailPrefetch';

vi.mock('../../utils/detailPrefetch', () => ({ warmTaskDetail: vi.fn() }));

const ID = 'a655896a-de5f-49bf-8a8b-1528a87262bd';

describe('taskDetailStore warm-up', () => {
  const open = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(warmTaskDetail).mockClear();
    open.mockClear();
    useTaskDetailStore.setState({ taskId: null, navigator: { open, close: vi.fn() } });
  });
  afterEach(() => {
    cancelPendingOpen();
    vi.useRealTimers();
  });

  it('starts loading on click, before the double-click delay ends', () => {
    scheduleOpenTaskDetails(ID, document.createElement('div'));
    expect(warmTaskDetail).toHaveBeenCalledWith(ID);
    expect(open).not.toHaveBeenCalled();
    vi.advanceTimersByTime(OPEN_DELAY_MS);
    expect(open).toHaveBeenCalledWith(ID, false);
  });

  it('warms an already-open panel before switching tasks', () => {
    useTaskDetailStore.setState({ taskId: 'current-task' });
    scheduleOpenTaskDetails(ID, document.createElement('div'));
    expect(warmTaskDetail).toHaveBeenCalledWith(ID);
    expect(open).toHaveBeenCalledWith(ID, true);
  });
});
