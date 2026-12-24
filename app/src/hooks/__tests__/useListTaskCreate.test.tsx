import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '../../api/queryClient';
import { fakePlannerApi } from '../../test/fakePlannerApi';
import type { Task } from '../../types/task';
import { useListTaskCreate } from '../useListTaskCreate';

vi.mock('../../utils/offlineQueue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/offlineQueue')>()),
  isOnline: () => true,
}));

afterEach(() => {
  queryClient.clear();
  vi.unstubAllGlobals();
});

describe('useListTaskCreate before the Inbox has loaded', () => {
  async function add(fields: { newCollectionName?: string }) {
    fakePlannerApi();
    let rows: Task[] = [];
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    const { result } = renderHook(
      () => useListTaskCreate({
        collectionId: undefined, tasks: [], setEditingId: vi.fn(), invalidate: async () => {},
        setTasks: (next) => { rows = typeof next === 'function' ? next(rows) : next; },
      }),
      { wrapper },
    );
    await act(() => result.current.handleAdd({ title: 'buy seeds', labelIds: [], newTagNames: [], ...fields }));
    return rows.map(({ title }) => title);
  }

  it('keeps the row of a task typed without a collection', async () => {
    expect(await add({})).toEqual(['buy seeds']);
  });

  it('takes away the row of a task filed in a new collection', async () => {
    expect(await add({ newCollectionName: 'Garden' })).toEqual([]);
  });
});
