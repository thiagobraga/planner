import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { typeText } from '../../test/editableText';
import { createTestQueryClient, renderWithProviders } from '../../test/render';
import type { ApiCollection, ApiTask, Preferences } from '../../types/api';
import type { CreateTaskInput } from '../../types/task';

const apiCreateTask = vi.hoisted(() => vi.fn<(input: CreateTaskInput) => Promise<ApiTask>>());

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  fetchCollections: async () => [{ id: 'col-calls', name: 'Calls', isArchived: false }] as ApiCollection[],
  fetchLabels: async () => [],
  fetchPreferences: async () => ({ dateDisplayFormat: 'text' }) as Preferences,
}));
vi.mock('../../api/tasks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/tasks')>()),
  apiCreateTask,
}));
vi.mock('../nav/TopBar', () => ({ TopBar: () => null }));
vi.mock('../detail/TaskDetailHost', () => ({ TaskDetailHost: () => null }));
vi.mock('../SearchOverlay', () => ({ SearchOverlay: () => null }));
vi.mock('../../hooks/useSync', () => ({ useSync: () => {} }));
vi.mock('../../hooks/useVersionCheck', () => ({ useVersionCheck: () => false }));

const { AppShell } = await import('../AppShell');

describe('AppShell quick add', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 14, 5) });
    apiCreateTask.mockReset().mockResolvedValue({ id: 'task-1' } as ApiTask);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates the task with every field recognised in the sentence', async () => {
    const client = createTestQueryClient();
    renderWithProviders(<AppShell />, client);
    await waitFor(() => expect(client.isFetching()).toBe(0));

    fireEvent.keyDown(window, { key: 'q' });
    const input = await screen.findByRole('textbox', { name: 'Task title' });
    await waitFor(() => expect(client.isFetching()).toBe(0));
    typeText(input, 'call anna on friday at 6 pm @calls !!');
    expect(screen.getByText('Dec 25')).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => expect(apiCreateTask).toHaveBeenCalledTimes(1));
    expect(apiCreateTask.mock.lastCall?.[0]).toMatchObject({
      title: 'call anna',
      dueDate: '2026-12-25',
      dueTime: '18:00',
      collectionId: 'col-calls',
      priority: 2,
      type: 'task',
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps the dialog open with the text when the task cannot be saved', async () => {
    apiCreateTask.mockRejectedValueOnce(new Error('Unavailable'));
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    const client = createTestQueryClient();
    renderWithProviders(<AppShell />, client);
    await waitFor(() => expect(client.isFetching()).toBe(0));

    fireEvent.keyDown(window, { key: 'q' });
    const input = await screen.findByRole('textbox', { name: 'Task title' });
    await waitFor(() => expect(client.isFetching()).toBe(0));
    typeText(input, 'call anna @calls');
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(input).toHaveTextContent('call anna @calls');
  });
});
