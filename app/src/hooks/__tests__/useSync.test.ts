import { renderHook, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';

let mockOn: ReturnType<typeof vi.fn>;
let mockOff: ReturnType<typeof vi.fn>;

let mockSocketId: string | undefined;

vi.mock('../../utils/socket', () => ({
  getSocket: () => ({ on: mockOn, off: mockOff, connected: true }),
  getSocketId: () => mockSocketId,
}));

import { useSync } from '../useSync';
import type { SyncEvent } from '../../contracts/sync';

describe('useSync', () => {
  beforeEach(() => {
    mockOn = vi.fn();
    mockOff = vi.fn();
    mockSocketId = 'socket-self';
  });

  /** An event as it arrives from the server. */
  const event = (over: Partial<SyncEvent> = {}): SyncEvent => ({
    id: 'e1',
    entityType: 'habit',
    eventType: 'updated',
    entityId: 'habit-1',
    userId: 'user-1',
    emittedAt: new Date().toISOString(),
    ...over,
  });

  it('ignores the echo of a change this session made', () => {
    const handler = vi.fn();
    renderHook(() => useSync(handler));
    const fire = mockOn.mock.calls[0][1] as (e: SyncEvent) => void;

    act(() => fire(event({ sourceId: 'socket-self' })));

    // Already applied optimistically and reconciled from the response; acting on
    // it would refetch over state that is already correct.
    expect(handler).not.toHaveBeenCalled();
  });

  it('handles the same change made by another session', () => {
    const handler = vi.fn();
    renderHook(() => useSync(handler));
    const fire = mockOn.mock.calls[0][1] as (e: SyncEvent) => void;

    act(() => fire(event({ sourceId: 'socket-other' })));

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('handles an unstamped event, which may be anyone\'s', () => {
    const handler = vi.fn();
    renderHook(() => useSync(handler));
    const fire = mockOn.mock.calls[0][1] as (e: SyncEvent) => void;

    act(() => fire(event()));

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('delivers a burst in order without redelivering duplicate event IDs', () => {
    const handler = vi.fn();
    renderHook(() => useSync(handler));
    const fire = mockOn.mock.calls[0][1] as (e: SyncEvent) => void;
    const events = [
      event({ id: 'create', eventType: 'created', payload: { title: 'New task' } }),
      event({ id: 'edit', eventType: 'updated', payload: { title: 'Edited task' } }),
      event({ id: 'complete', eventType: 'completed' }),
      event({ id: 'delete', eventType: 'deleted' }),
    ];

    act(() => {
      for (const change of events) {
        fire(change);
        fire(change);
      }
    });

    expect(handler.mock.calls).toEqual(events.map((change) => [change]));
  });

  it('keeps duplicate protection when the consumer callback changes', () => {
    const first = vi.fn();
    const second = vi.fn();
    const change = event();
    const next = event({ id: 'next' });
    const { rerender } = renderHook(({ handler }) => useSync(handler), {
      initialProps: { handler: first },
    });
    const fireFirst = mockOn.mock.calls[0][1] as (e: SyncEvent) => void;
    act(() => fireFirst(change));

    rerender({ handler: second });
    const fireSecond = mockOn.mock.calls.at(-1)![1] as (e: SyncEvent) => void;
    act(() => {
      fireSecond(change);
      fireSecond(next);
    });

    expect(first).toHaveBeenCalledExactlyOnceWith(change);
    expect(second).toHaveBeenCalledExactlyOnceWith(next);
  });
});
