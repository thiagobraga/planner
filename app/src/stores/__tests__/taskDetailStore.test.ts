import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelPendingOpen, OPEN_DELAY_MS, handleRowClick, useTaskDetailStore } from '../taskDetailStore';
import { warmTaskDetail } from '../../utils/detailPrefetch';

vi.mock('../../utils/detailPrefetch', () => ({ warmTaskDetail: vi.fn() }));

const ID = 'a655896a-de5f-49bf-8a8b-1528a87262bd';

describe('taskDetailStore warm-up', () => {
  const open = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(warmTaskDetail).mockClear();
    open.mockClear();
    useTaskDetailStore.setState({ taskId: null, navigator: { open, openPage: vi.fn(), close: vi.fn() } });
  });
  afterEach(() => {
    cancelPendingOpen();
    vi.useRealTimers();
  });

  it('starts loading on click and runs the single action only after the double-click window', () => {
    const single = vi.fn();
    const double = vi.fn();
    handleRowClick(ID, single, double);
    expect(warmTaskDetail).toHaveBeenCalledWith(ID);
    expect(single).not.toHaveBeenCalled();
    vi.advanceTimersByTime(OPEN_DELAY_MS);
    expect(single).toHaveBeenCalledTimes(1);
    expect(double).not.toHaveBeenCalled();
  });

  it('runs only the double action for two clicks on the same item', () => {
    const single = vi.fn();
    const double = vi.fn();
    handleRowClick(ID, single, double);
    vi.advanceTimersByTime(OPEN_DELAY_MS - 20);
    handleRowClick(ID, single, double);
    vi.advanceTimersByTime(OPEN_DELAY_MS * 2);
    expect(double).toHaveBeenCalledTimes(1);
    expect(single).not.toHaveBeenCalled();
  });

  it('treats a click on another item as a new single click', () => {
    const first = vi.fn();
    const second = vi.fn();
    const double = vi.fn();
    handleRowClick(ID, first, double);
    handleRowClick('other', second, double);
    vi.advanceTimersByTime(OPEN_DELAY_MS * 2);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(double).not.toHaveBeenCalled();
  });

  it('a click after the window has closed is a fresh single click', () => {
    const single = vi.fn();
    const double = vi.fn();
    handleRowClick(ID, single, double);
    vi.advanceTimersByTime(OPEN_DELAY_MS + 10);
    handleRowClick(ID, single, double);
    vi.advanceTimersByTime(OPEN_DELAY_MS + 10);
    expect(single).toHaveBeenCalledTimes(2);
    expect(double).not.toHaveBeenCalled();
  });

  it('cancelPendingOpen drops a waiting single click', () => {
    const single = vi.fn();
    handleRowClick(ID, single, vi.fn());
    cancelPendingOpen();
    vi.advanceTimersByTime(OPEN_DELAY_MS * 2);
    expect(single).not.toHaveBeenCalled();
  });
});
