import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { typeText } from '../../test/editableText';
import { fakePlannerApi, HOME, INBOX, label, task, WORK } from '../../test/fakePlannerApi';
import { openPage } from '../../test/renderPage';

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

const list = () => screen.getAllByRole('list', { name: 'Task list' })[0];
const rowOf = (title: string) => within(list()).queryByText(title)?.closest<HTMLElement>('[data-task-id]') ?? null;
const field = () => within(list()).getByRole('textbox', { name: 'Task title' });
const slots = () => within(list()).queryByRole('group', { name: 'Recognized in the text' });

/** Opens the title of a row the way the keyboard does, and types over it. */
function edit(title: string, text: string) {
  fireEvent.keyDown(rowOf(title)!, { key: 'Enter', shiftKey: true });
  typeText(field(), text);
}

describe.each([
  { page: 'the Inbox', path: '/inbox', here: INBOX },
  { page: 'a collection', path: `/collection/${HOME.id}`, here: HOME },
])('editing a title in the list of $page', ({ path, here }) => {
  const open = async () => {
    const api = fakePlannerApi({
      labels: [label('house')],
      tasks: [
        task('rent', 'pay rent', { collectionId: here.id, labels: [label('house')], priority: 3 }),
        task('receipt', 'keep the receipt', { collectionId: here.id, parentTaskId: 'rent', depth: 1 }),
        task('call', 'call ana tomorrow', { collectionId: here.id, orderValue: 1000 }),
      ],
    });
    return { api, ...(await openPage(path)) };
  };

  it('saves the fields typed into it, next to the tags it has, and shows them on the row', async () => {
    const { api, settled } = await open();
    edit('pay rent', 'pay rent tomorrow at 9am !! #bills');
    expect(slots()).toHaveTextContent('09:00');
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(rowOf('pay rent')).toBeInTheDocument();
    await settled();

    expect(api.updated).toEqual([
      expect.objectContaining({
        id: 'rent', title: 'pay rent', dueDate: '2026-12-23', dueTime: '09:00', priority: 2, labelIds: ['label-house', 'label-bills'],
      }),
    ]);
    const row = rowOf('pay rent');
    for (const shown of ['!2', '12/23', 'house', 'bills']) expect(row).toHaveTextContent(shown);
    expect(rowOf('keep the receipt')).toHaveTextContent('12/23');
    expect(field()).toBeEmptyDOMElement();
    expect(field()).toHaveFocus();
  });

  it('sends one rename when only words changed, whatever the title already said', async () => {
    const { api, settled } = await open();
    edit('call ana tomorrow', 'call anna tomorrow');
    expect(slots()).not.toBeInTheDocument();
    act(() => field().blur());
    await settled();

    expect(api.updated).toEqual([{ id: 'call', title: 'call anna tomorrow' }]);
    expect(rowOf('call anna tomorrow')).toBeInTheDocument();
    expect(api.requests.filter((request) => !request.startsWith('GET'))).toEqual(['PATCH /tasks/call']);
  });

  it('takes the row and its subtasks away when a typed collection files it elsewhere', async () => {
    const { api, client, settled } = await open();
    client.setQueryData(['collection', WORK.id], { tasks: [] });
    edit('pay rent', 'pay rent @work');
    fireEvent.keyDown(field(), { key: 'Enter' });
    typeText(field(), 'next one');
    await settled();

    expect(api.requests).toContain('PATCH /tasks/rent/move');
    expect(rowOf('pay rent')).not.toBeInTheDocument();
    expect(rowOf('keep the receipt')).not.toBeInTheDocument();
    expect(rowOf('call ana tomorrow')).toBeInTheDocument();
    expect(field()).toHaveTextContent('next one');
    expect(client.getQueryState(['collection', WORK.id])?.isInvalidated).toBe(true);
  });

  it('takes the row away to a typed collection that did not exist', async () => {
    const { api, settled } = await open();
    edit('pay rent', 'pay rent @Bills');
    act(() => field().blur());
    await settled();

    expect(api.requests.filter((request) => !request.startsWith('GET'))).toEqual([
      'POST /collections', 'PATCH /tasks/rent/move', 'PATCH /tasks/rent',
    ]);
    expect(rowOf('pay rent')).not.toBeInTheDocument();
    expect(rowOf('call ana tomorrow')).toBeInTheDocument();
  });

  it('leaves the task where it was and shows what was typed when the collection cannot be created', async () => {
    const { api, settled } = await open();
    api.failNextCollection();
    edit('pay rent', 'pay the rent @Bills');
    act(() => field().blur());
    await settled();

    expect(api.updated).toEqual([]);
    expect(rowOf('pay rent')).toBeInTheDocument();
    expect(within(list()).getByRole('alert')).toHaveTextContent('Could not save "pay the rent @Bills". Try again.');
  });

  it('keeps the row with its error when only the move to a new collection was saved', async () => {
    const { api, settled } = await open();
    api.failNextUpdate();
    edit('pay rent', 'pay the rent @Bills');
    act(() => field().blur());
    await settled();

    expect(rowOf('pay rent')).toBeInTheDocument();
    expect(within(list()).getByRole('alert')).toHaveTextContent('pay the rent @Bills');
  });

  it('puts the old title back and shows what was typed when saving fails, until it is saved', async () => {
    const { api, settled } = await open();
    api.failNextUpdate();
    edit('pay rent', 'pay the rent tomorrow');
    act(() => field().blur());
    await settled();

    expect(rowOf('pay the rent')).not.toBeInTheDocument();
    expect(rowOf('pay rent')).not.toHaveTextContent('12/23');
    expect(within(list()).getByRole('alert')).toHaveTextContent('Could not save "pay the rent tomorrow". Try again.');

    edit('pay rent', 'pay the rent tomorrow');
    act(() => field().blur());
    await settled();
    expect(rowOf('pay the rent')).toHaveTextContent('12/23');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps the row with its error when only the move was saved, and finishes on the next try', async () => {
    const { api, settled } = await open();
    api.failNextUpdate();
    edit('pay rent', 'pay the rent @work');
    act(() => field().blur());
    await settled();
    expect(rowOf('pay rent')).toBeInTheDocument();
    expect(within(list()).getByRole('alert')).toHaveTextContent('pay the rent @work');

    edit('pay rent', 'pay the rent @work');
    act(() => field().blur());
    await settled();
    expect(rowOf('pay rent')).not.toBeInTheDocument();
    expect(rowOf('pay the rent')).not.toBeInTheDocument();
  });

  it('deletes a task whose title is cleared, and keeps one that has subtasks', async () => {
    const { api, settled } = await open();
    edit('call ana tomorrow', '');
    fireEvent.keyDown(field(), { key: 'Enter' });
    await settled();
    expect(rowOf('call ana tomorrow')).not.toBeInTheDocument();

    edit('pay rent', '');
    act(() => field().blur());
    await settled();
    expect(rowOf('pay rent')).toBeInTheDocument();
    expect(api.requests.filter((request) => !request.startsWith('GET'))).toEqual(['DELETE /tasks/call']);
  });
});
