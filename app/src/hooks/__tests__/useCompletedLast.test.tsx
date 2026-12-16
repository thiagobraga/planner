import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useCompletedLast } from '../useCompletedLast';
import type { Preferences } from '../../types/api';
import type { ViewLayout } from '../../types/view';

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  fetchPreferences: vi.fn(),
}));

import { fetchPreferences } from '../../api/client';
const mockFetchPreferences = vi.mocked(fetchPreferences);

const base = { userId: 'u1', hideCompletedTasks: false, showNotes: true } as Preferences;

async function render(prefs: Partial<Preferences>, layout: ViewLayout) {
  mockFetchPreferences.mockResolvedValue({ ...base, ...prefs });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const hook = renderHook(() => useCompletedLast(layout), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
  await waitFor(() => expect(mockFetchPreferences).toHaveBeenCalled());
  return hook;
}

describe('useCompletedLast', () => {
  beforeEach(() => mockFetchPreferences.mockReset());

  it('is on by default for the List layout when completed tasks are visible', async () => {
    const { result } = await render({}, 'list');
    await waitFor(() => expect(result.current).toBe(true));
  });

  it('is off when the preference is off', async () => {
    const { result } = await render({ moveCompletedToEnd: false }, 'list');
    await waitFor(() => expect(result.current).toBe(false));
  });

  it('is off when completed tasks are hidden', async () => {
    const { result } = await render({ moveCompletedToEnd: true, hideCompletedTasks: true }, 'list');
    await waitFor(() => expect(result.current).toBe(false));
  });

  it('is off outside the List layout', async () => {
    const { result } = await render({ moveCompletedToEnd: true }, 'columns');
    await waitFor(() => expect(mockFetchPreferences).toHaveReturned());
    expect(result.current).toBe(false);
  });
});
