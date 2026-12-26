import { waitFor } from '@testing-library/react';
import { useQuery } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../test/render';
import { CollectionBoard } from '../CollectionBoard';
import { PlannerDragProvider } from '../../../contexts/PlannerDragContext';
import { apiSeedStatuses } from '../../../api/client';
import type { ApiStatus, ApiTask } from '../../../types/api';

vi.mock('../../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/client')>()),
  apiSeedStatuses: vi.fn().mockResolvedValue([]),
}));

const status: ApiStatus = {
  id: 's1', collectionId: 'c1', name: 'Todo', color: '#adb9c1', orderValue: 0,
  nextStatusMode: 'default', nextStatusId: null, acceptStatusId: null, rejectStatusId: null,
  createdAt: '2026-11-20T00:00:00Z', updatedAt: '2026-11-20T00:00:00Z',
};

const task = (statusId: string | null) => ({
  id: 't1', title: 'Loose', collectionId: 'c1', isCompleted: false, priority: 4, orderValue: 0, type: 'task', statusId,
}) as ApiTask;

function renderBoard(statuses: ApiStatus[], tasks: ApiTask[] = []) {
  return renderWithProviders(
    <PlannerDragProvider>
      <CollectionBoard
        collectionId="c1"
        queryKey={['collection', 'c1']}
        groupBy="status"
        tasks={tasks}
        statuses={statuses}
        completionStatusId={null}
        sections={[]}
        boardOrder={{ status: {}, priority: {} }}
      />
    </PlannerDragProvider>,
  );
}

describe('CollectionBoard status seeding', () => {
  beforeEach(() => vi.mocked(apiSeedStatuses).mockClear());

  it('seeds default statuses for a collection that has none', async () => {
    renderBoard([]);
    await waitFor(() => expect(apiSeedStatuses).toHaveBeenCalledWith('c1'));
  });

  it('still seeds when a task has no status yet, so it gets filed into a column', async () => {
    renderBoard([status], [task(null)]);
    await waitFor(() => expect(apiSeedStatuses).toHaveBeenCalledWith('c1'));
  });

  // The board mounts on the List's copy while its own first fetch, older than the seed, is in flight.
  it('refetches after seeding even while its first view load is in flight', async () => {
    const fetchView = vi.fn(() => new Promise<never>(() => {}));
    function LoadingView() {
      useQuery({ queryKey: ['collection', 'c1'], queryFn: fetchView });
      return null;
    }
    renderWithProviders(
      <>
        <LoadingView />
        <PlannerDragProvider>
          <CollectionBoard collectionId="c1" queryKey={['collection', 'c1']} groupBy="status" tasks={[task(null)]}
            statuses={[status]} completionStatusId={null} sections={[]} boardOrder={{ status: {}, priority: {} }} />
        </PlannerDragProvider>
      </>,
    );
    await waitFor(() => expect(fetchView).toHaveBeenCalledTimes(2));
  });

  it('does not post a seed, and refetch the view, when statuses exist and every task is filed', async () => {
    renderBoard([status], [task('s1')]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(apiSeedStatuses).not.toHaveBeenCalled();
  });
});
