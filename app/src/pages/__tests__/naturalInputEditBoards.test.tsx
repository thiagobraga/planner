import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { typeText } from '../../test/editableText';
import { fakePlannerApi, HOME, INBOX, status, task } from '../../test/fakePlannerApi';
import { openPage } from '../../test/renderPage';
import type { BoardViewSettings } from '../../types/api';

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

const column = (id: string) => document.querySelector<HTMLElement>(`[data-column-id="${id}"]`)!;
const rowOf = (scope: HTMLElement, title: string) => within(scope).queryByText(title)?.closest<HTMLElement>('[data-task-id]') ?? null;
const field = () => screen.getByRole('textbox', { name: 'Task title' });

function edit(scope: HTMLElement, title: string, text: string) {
  fireEvent.keyDown(rowOf(scope, title)!, { key: 'Enter', shiftKey: true });
  typeText(field(), text);
  act(() => field().blur());
}

describe.each([
  { page: 'the Inbox', path: '/inbox', here: INBOX },
  { page: 'a collection', path: `/collection/${HOME.id}`, here: HOME },
])('editing a title in a notebook column of $page', ({ path, here }) => {
  const openBoard = async (settings: BoardViewSettings) => {
    const api = fakePlannerApi({
      statuses: [status('todo', 'Todo', 0, here.id)],
      tasks: [
        task('rent', 'pay rent', { collectionId: here.id, statusId: 'todo' }),
        task('call', 'call ana', { collectionId: here.id, statusId: 'todo', orderValue: 1000 }),
      ],
      preferences: { boardViewModes: { [here.id]: { layout: 'columns', style: 'notebook', ...settings } } },
    });
    return { api, ...(await openPage(path)) };
  };

  it('moves the row to the column of a typed priority', async () => {
    const { api, settled } = await openBoard({ groupBy: 'priority' });
    edit(column('priority:4'), 'pay rent', 'pay rent tomorrow !!');
    await settled();

    expect(api.updated).toEqual([{ id: 'rent', title: 'pay rent', dueDate: '2026-12-23', priority: 2 }]);
    expect(rowOf(column('priority:4'), 'pay rent')).not.toBeInTheDocument();
    expect(rowOf(column('priority:2'), 'pay rent')).toHaveTextContent('12/23');
  });

  it('shows a changed title, and lets go of a row filed elsewhere', async () => {
    const { settled } = await openBoard({ groupBy: 'status' });
    edit(column('status:todo'), 'pay rent', 'pay the rent');
    await settled();
    expect(rowOf(column('status:todo'), 'pay the rent')).toBeInTheDocument();

    edit(column('status:todo'), 'pay the rent', 'pay the rent @work');
    await settled();
    expect(screen.queryByText('pay the rent')).not.toBeInTheDocument();
    expect(rowOf(column('status:todo'), 'call ana')).toBeInTheDocument();
  });

  it('says on the row that it could not be saved', async () => {
    const { api, settled } = await openBoard({ groupBy: 'status' });
    api.failNextUpdate();
    edit(column('status:todo'), 'pay rent', 'pay the rent tomorrow');
    await settled();

    expect(rowOf(column('status:todo'), 'pay rent')).toBeInTheDocument();
    expect(within(column('status:todo')).getByRole('alert')).toHaveTextContent('Could not save "pay the rent tomorrow". Try again.');
  });
});

describe('editing a title in a notebook column of Daily', () => {
  it('moves the row to the column of a typed day', async () => {
    fakePlannerApi({
      tasks: [task('rent', 'pay rent', { dueDate: '2026-12-22' })],
      preferences: { boardViewModes: { daily: { layout: 'columns', style: 'notebook' } } },
    });
    const { settled } = await openPage('/daily/columns');
    const dayColumn = (iso: string) => column(`day:${iso}`);
    edit(dayColumn('2026-12-22'), 'pay rent', 'pay rent tomorrow !!');
    await settled();

    expect(rowOf(dayColumn('2026-12-22'), 'pay rent')).not.toBeInTheDocument();
    expect(rowOf(dayColumn('2026-12-23'), 'pay rent')).toHaveTextContent('!2');
  });

  it('keeps the next row while the columns are read again', async () => {
    const api = fakePlannerApi({
      tasks: [task('rent', 'pay rent', { dueDate: '2026-12-22' })],
      preferences: { boardViewModes: { daily: { layout: 'columns', style: 'notebook' } } },
    });
    const { settled } = await openPage('/daily/columns');
    fireEvent.keyDown(rowOf(column('day:2026-12-22'), 'pay rent')!, { key: 'Enter', shiftKey: true });
    await settled();
    typeText(field(), 'pay rent tomorrow');
    fireEvent.keyDown(field(), { key: 'Enter' });
    typeText(field(), 'next one');
    const reads = () => api.requests.filter((request) => request.startsWith('GET /daily/')).length;
    const readsBefore = reads();
    await waitFor(() => expect(reads()).toBeGreaterThan(readsBefore));
    await settled();

    expect(rowOf(column('day:2026-12-23'), 'pay rent')).toBeInTheDocument();
    expect(within(column('day:2026-12-22')).getByRole('textbox', { name: 'Task title' })).toHaveTextContent('next one');
  });
});
