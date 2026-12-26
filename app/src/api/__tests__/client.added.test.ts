import 'fake-indexeddb/auto';
import { vi, describe, it, expect, afterEach } from 'vitest';
import type { ApiTask } from '../../types/api';

// Tests for app/src/api/client.ts (added from feat/full-coverage-tests)

describe('api client unit tests', () => {
  afterEach(() => {
    vi.resetAllMocks();
    Object.defineProperty(document, 'cookie', { value: '', configurable: true });
    vi.unstubAllGlobals();
  });

  it('ApiError.fieldErrors narrows details to ValidationDetail[]', async () => {
    const { ApiError } = await import('../client');
    const err = new ApiError({
      message: 'bad',
      code: 'VALIDATION',
      status: 400,
      details: [{ field: 'email', message: 'invalid' }, { nope: true }],
    });

    const fields = err.fieldErrors();
    expect(fields).toEqual([{ field: 'email', message: 'invalid' }]);
  });

  it('includes X-XSRF-TOKEN and X-Socket-Id headers when present', async () => {
    vi.resetModules();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);

    Object.defineProperty(document, 'cookie', { value: 'planner_csrf=tok123:meta', configurable: true });

    vi.doMock('../../utils/socket', () => ({ getSocketId: () => 'socket-42' }));

    const { request } = await import('../client');

    await request('/preferences');

    expect(fetchMock).toHaveBeenCalled();
    const init = fetchMock.mock.calls[0][1];
    expect(init.headers['X-XSRF-TOKEN']).toBe('tok123');
    expect(init.headers['X-Socket-Id']).toBe('socket-42');
  });

  it('fetchDaily asks for one range through a single path request', async () => {
    vi.resetModules();
    const view = { from: '2026-10-05', to: '2026-10-11', today: '2026-10-07', overdue: [], days: [] };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => view });
    vi.stubGlobal('fetch', fetchMock);
    vi.doMock('../../utils/socket', () => ({ getSocketId: () => undefined }));

    const { fetchDaily } = await import('../client');

    await expect(fetchDaily('2026-10-05', '2026-10-11')).resolves.toEqual(view);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/daily/2026-10-05/2026-10-11');
  });

  it('queues DELETE calls when offline and returns undefined', async () => {
    vi.resetModules();
    const enqueue = vi.fn().mockResolvedValue(undefined);
    vi.doMock('../../utils/offlineQueue', () => ({ isOnline: () => false, enqueueMutation: enqueue }));
    vi.doMock('../../utils/socket', () => ({ getSocketId: () => undefined }));

    const { setCurrentUserId, apiDeleteTask } = await import('../client');
    setCurrentUserId('u-9');

    const res = await apiDeleteTask('t-9');
    expect(res).toBeUndefined();
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue.mock.calls[0][0]).toMatchObject({ method: 'DELETE', path: '/tasks/t-9', ownerUserId: 'u-9' });
  });

  it('returns client-provided id for offline POST create', async () => {
    vi.resetModules();
    const enqueue = vi.fn().mockResolvedValue(undefined);
    vi.doMock('../../utils/offlineQueue', () => ({ isOnline: () => false, enqueueMutation: enqueue }));
    vi.doMock('../../utils/socket', () => ({ getSocketId: () => undefined }));

    const { setCurrentUserId, request } = await import('../client');
    setCurrentUserId('u-10');

    const task = await request<ApiTask>('/tasks', { method: 'POST', body: JSON.stringify({ id: 'cli-1', title: 'x', priority: 1 }) });
    expect(task.id).toBe('cli-1');
    expect(enqueue).toHaveBeenCalled();
    const queued = enqueue.mock.calls[0][0];
    expect(queued.path).toBe('/tasks');
    expect(JSON.parse(queued.body)).toMatchObject({ id: 'cli-1', title: 'x' });
  });

  it('setCurrentUserId and getCurrentUserId work', async () => {
    vi.resetModules();
    const { setCurrentUserId, getCurrentUserId } = await import('../client');
    setCurrentUserId('me');
    expect(getCurrentUserId()).toBe('me');
    setCurrentUserId(null);
    expect(getCurrentUserId()).toBeNull();
  });
});
