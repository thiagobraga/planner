import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useTaskVisibilityPreferences } from '../useTaskVisibilityPreferences';
import type { Preferences } from '../../types/api';

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  apiUpdatePreferences: vi.fn(),
}));

import { apiUpdatePreferences } from '../../api/client';
const mockUpdate = vi.mocked(apiUpdatePreferences);

const base = { userId: 'u1', hideCompletedTasks: false, showNotes: true, moveCompletedToEnd: true } as Preferences;

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(['preferences'], base);
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const onUpdated = vi.fn();
  const hook = renderHook(() => useTaskVisibilityPreferences(base, onUpdated), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
  return { ...hook, queryClient, invalidate, onUpdated };
}

describe('useTaskVisibilityPreferences', () => {
  beforeEach(() => mockUpdate.mockReset());

  it('refetches the task lists when completed tasks are hidden', async () => {
    mockUpdate.mockResolvedValue({ ...base, hideCompletedTasks: true });
    const { result, invalidate, onUpdated } = setup();

    act(() => result.current.setHideCompletedTasks(true));

    await waitFor(() => expect(onUpdated).toHaveBeenCalledTimes(1));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['inbox'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['collection'] });
  });

  it('keeps the task lists as they are when only the completed-last order changes', async () => {
    mockUpdate.mockResolvedValue({ ...base, moveCompletedToEnd: false });
    const { result, queryClient, invalidate, onUpdated } = setup();

    act(() => result.current.setMoveCompletedToEnd(false));

    await waitFor(() => expect(queryClient.getQueryData<Preferences>(['preferences'])?.moveCompletedToEnd).toBe(false));
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(invalidate).not.toHaveBeenCalled();
    expect(onUpdated).not.toHaveBeenCalled();
  });
});
