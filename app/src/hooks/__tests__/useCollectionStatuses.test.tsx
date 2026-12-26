import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { fakePlannerApi, HOME, status, task } from '../../test/fakePlannerApi';
import { createTestQueryClient } from '../../test/render';
import { useCollectionStatuses } from '../useCollectionStatuses';
import { useCollectionView } from '../useCollectionView';

vi.mock('../../utils/socket', () => ({ getSocketId: () => 'socket-1', getSocket: () => ({ on: vi.fn(), off: vi.fn() }) }));

afterEach(() => vi.unstubAllGlobals());

it('leaves the page that lent its statuses able to reload', async () => {
  const api = fakePlannerApi({ statuses: [status('todo', 'To do', 0)], tasks: [task('water', 'water plants')] });
  const client = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const page = renderHook(() => useCollectionView(HOME.id, false), { wrapper });
  await waitFor(() => expect(page.result.current.data).toBeDefined());
  const menu = renderHook(() => useCollectionStatuses(HOME.id, page.result.current.data), { wrapper });
  expect(menu.result.current.statuses.map(({ name }) => name)).toEqual(['To do']);

  api.changeTask('water', { title: 'water the plants' });
  await act(() => client.invalidateQueries());
  await waitFor(() => expect(page.result.current.data?.tasks[0].title).toBe('water the plants'));
});
