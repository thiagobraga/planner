import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SyncEvent } from '../../../contracts/sync';
import type { TaskFieldValue } from '../../../contracts/customField';
import type { TaskDetailDto } from '../../../contracts/taskDetail';
import { fieldValue } from '../../../test/customFields';
import { createTestQueryClient, queriesSettled, renderWithProviders } from '../../../test/render';
import { useTaskDetailStore } from '../../../stores/taskDetailStore';
import { TaskDetailHost } from '../TaskDetailHost';

const listeners = new Set<(event: SyncEvent) => void>();
vi.mock('../../../utils/socket', () => ({
  getSocketId: () => 'this-tab',
  getSocket: () => ({
    on: (_name: string, listener: (event: SyncEvent) => void) => listeners.add(listener),
    off: (_name: string, listener: (event: SyncEvent) => void) => listeners.delete(listener),
  }),
}));

const TASK = '11111111-1111-4111-8111-111111111111';
let fields: TaskFieldValue[] = [];

const detail = (): TaskDetailDto => ({
  task: {
    id: TASK, title: 'Ship it', parentTaskId: null, collectionId: 'col', sectionId: null, type: 'task', isCompleted: false, statusId: null,
    priority: 4, dueDate: null, deadlineDate: null, orderValue: 0, depth: 0, dueTime: null, endTime: null, durationMinutes: null,
    deadlineTime: null, recurrenceRule: null, labels: [], fields,
  },
  collection: { id: 'col', name: 'Work', color: '#7a9e7e' }, section: null, status: null, ancestors: [], claim: null, descendants: [],
});

describe('custom fields changed in another tab', () => {
  const client = createTestQueryClient();

  beforeEach(() => {
    fields = [fieldValue()];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => {
        if (url.endsWith('/comments')) return [];
        if (url.endsWith('/document')) return { taskId: TASK, content: { type: 'doc', content: [] }, schemaVersion: 1, revision: 0, updatedAt: null, updatedBy: null };
        return detail();
      },
    })));
  });

  afterEach(async () => {
    await queriesSettled(client);
    vi.unstubAllGlobals();
    useTaskDetailStore.setState({ taskId: null, navigator: null, origin: null, focusRequest: 0, leaveGuard: null });
  });

  const sync = (event: Pick<SyncEvent, 'entityType' | 'eventType'>) => act(async () => {
    const full: SyncEvent = { id: crypto.randomUUID(), entityId: 'x', userId: 'u', emittedAt: '2026-12-23T00:00:00Z', sourceId: 'other-tab', ...event };
    listeners.forEach((listener) => listener(full));
  });

  it('updates the open panel after a value change, a rename and a delete', async () => {
    renderWithProviders(<TaskDetailHost />, client, [`/inbox?task=${TASK}`]);
    expect(await screen.findByText('649', undefined, { timeout: 5000 })).toBeInTheDocument();

    fields = [fieldValue({ value: '650' })];
    await sync({ entityType: 'task', eventType: 'updated' });
    expect(await screen.findByText('650')).toBeInTheDocument();

    fields = [fieldValue({ value: '650', name: 'Issue' })];
    await sync({ entityType: 'custom_field', eventType: 'updated' });
    expect(await screen.findByText('Issue')).toBeInTheDocument();

    fields = [];
    await sync({ entityType: 'custom_field', eventType: 'deleted' });
    await waitFor(() => expect(screen.queryByText('650')).not.toBeInTheDocument());
  });
});
