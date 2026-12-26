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
  await waitFor(() => expect(queryClient.getQueryData(['preferences'])).toBeDefined());
  return hook;
}

describe('useCompletedLast', () => {
  beforeEach(() => mockFetchPreferences.mockReset());

  it.each<[string, Partial<Preferences>, ViewLayout, boolean]>([
    ['is on by default in the List layout', { moveCompletedToEnd: undefined }, 'list', true],
    ['is off when the preference is off', { moveCompletedToEnd: false }, 'list', false],
    ['is off when completed tasks are hidden', { moveCompletedToEnd: true, hideCompletedTasks: true }, 'list', false],
    ['is off outside the List layout', { moveCompletedToEnd: true }, 'columns', false],
  ])('%s', async (_name, prefs, layout, expected) => {
    const { result } = await render(prefs, layout);
    expect(result.current).toBe(expected);
  });
});
