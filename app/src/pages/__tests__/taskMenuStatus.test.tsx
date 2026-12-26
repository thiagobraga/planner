import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakePlannerApi, HOME, INBOX, status, task } from '../../test/fakePlannerApi';
import { openPage } from '../../test/renderPage';
import type { ApiTask } from '../../types/api';

vi.mock('../../utils/socket', () => ({ getSocketId: () => 'socket-1', getSocket: () => ({ on: vi.fn(), off: vi.fn() }) }));
vi.mock('../../utils/offlineQueue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/offlineQueue')>()),
  isOnline: () => true,
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 14, 5) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const TODAY = '2026-12-22';

const PAGES = [
  { page: 'Collections', path: `/collection/${HOME.id}`, home: HOME.id },
  { page: 'Daily', path: '/daily/list', home: HOME.id },
  { page: 'Inbox', path: '/inbox', home: INBOX.id },
];

async function openMenu(path: string, home: string, fields: Partial<ApiTask>) {
  const api = fakePlannerApi({
    statuses: [status('doing', 'Doing', 0, home), status('done', 'Done', 1, home)],
    completionStatusIds: { [home]: 'done' },
    tasks: [task('water', 'water plants', { collectionId: home, dueDate: TODAY, statusId: 'doing', ...fields })],
  });
  const page = await openPage(path);
  const row = screen.getAllByText('water plants').map((el) => el.closest('[data-task-id]')).find(Boolean)!;
  fireEvent.contextMenu(row);
  await page.settled();
  const choose = async (name: string) => {
    act(() => screen.getByRole('menuitem', { name }).click());
    await page.settled();
  };
  return { api, choose, ...page };
}

describe.each(PAGES)('the stage items of the task menu on $page', ({ path, home }) => {
  it('leave the next occurrence of a repeating task when they send it to the completion status', async () => {
    const { api, choose } = await openMenu(path, home, { recurrenceRule: { type: 'daily', interval: 1 } });
    await choose('Move to Done');

    expect(api.writes.map(({ request }) => request)).toEqual(['POST /tasks/water/complete']);
    expect(api.tasks().map(({ dueDate, isCompleted }) => ({ dueDate, isCompleted }))).toEqual([
      { dueDate: TODAY, isCompleted: true },
      { dueDate: '2026-12-23', isCompleted: false },
    ]);
  });
});
