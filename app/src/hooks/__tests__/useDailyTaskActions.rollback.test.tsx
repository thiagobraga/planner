import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import { useLayoutEffect, useState } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { apiToggleTask } from '../../api/client';
import type { DaySection } from '../../types/daily';
import type { Task } from '../../types/task';
import { useDailyTaskActions } from '../useDailyTaskActions';

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  apiToggleTask: vi.fn(),
}));

const loaded = [{ key: '2026-12-23', tasks: [{ id: 'task-1', title: 'Visible task', isCompleted: false } as Task] }] as DaySection[];
let shown: DaySection[];
let load: () => void;

// Completes the task in the same commit that first shows it, before passive effects run.
function Page() {
  const [sections, setSections] = useState<DaySection[]>([]);
  const { handleToggle } = useDailyTaskActions({
    locale: 'en', todayKey: '2026-12-23', dateFormat: 'MMM d', prefs: undefined,
    sections, setSections, setAllTasks: () => {}, refreshDaily: () => {},
  });
  useLayoutEffect(() => {
    shown = sections;
    if (sections === loaded && !vi.mocked(apiToggleTask).mock.calls.length) handleToggle('task-1');
  });
  load = () => setSections(loaded);
  return null;
}

beforeEach(() => {
  vi.mocked(apiToggleTask).mockReset().mockRejectedValue(new Error('nope'));
});

it('restores the rows on screen when a task completed right after loading fails to save', async () => {
  render(<QueryClientProvider client={new QueryClient()}><Page /></QueryClientProvider>);
  await act(async () => load());
  expect(apiToggleTask).toHaveBeenCalledWith('task-1', true);
  expect(shown).toEqual(loaded);
});
