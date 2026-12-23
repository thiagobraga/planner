import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { typeText } from '../../test/editableText';
import { fakePlannerApi, HOME, INBOX, section, task, WORK } from '../../test/fakePlannerApi';
import { enterText, openPage } from '../../test/renderPage';

vi.mock('../../utils/socket', () => ({ getSocketId: () => 'socket-1', getSocket: () => ({ on: vi.fn(), off: vi.fn() }) }));
vi.mock('../../utils/offlineQueue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/offlineQueue')>()),
  isOnline: () => true,
}));

const TYPED = { title: 'pay rent', dueDate: '2026-12-23', priority: 2 };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 14, 5) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const lists = () => screen.getAllByRole('list', { name: 'Task list' });
const rowOf = (list: HTMLElement, title: string) => within(list).getByText(title).closest<HTMLElement>('[data-task-id]')!;

describe.each([
  { page: 'the Inbox', path: '/inbox', here: INBOX, away: WORK, awayTag: '#work' },
  { page: 'a collection', path: `/collection/${HOME.id}`, here: HOME, away: WORK, awayTag: '#work' },
])('typing a task into the list of $page', ({ path, here, away, awayTag }) => {
  const open = async () => {
    const api = fakePlannerApi({
      sections: [section('bills', 'Bills', here.id)],
      tasks: [task('first', 'First task', { collectionId: here.id })],
    });
    return { api, ...(await openPage(path)) };
  };
  const endOfList = () => screen.getAllByRole('textbox', { name: 'New task…' })[0];
  const endOfSection = () => screen.getAllByRole('textbox', { name: 'New task…' })[1];

  it('saves every typed field and shows them on the row', async () => {
    const { api, settled } = await open();
    act(() => endOfList().focus());
    typeText(endOfList(), `pay rent tomorrow #${here.name.toLowerCase()} !!`);
    expect(screen.getByRole('group', { name: 'Recognized in the text' })).toHaveTextContent(here.name);
    fireEvent.keyDown(endOfList(), { key: 'Enter' });
    expect(within(lists()[0]).getByText('pay rent')).toBeInTheDocument();
    await settled();

    expect(api.created).toEqual([{ ...TYPED, collectionId: here.id }]);
    const row = rowOf(lists()[0], 'pay rent');
    expect(row).toHaveTextContent('!2');
    expect(row).toHaveTextContent('12/23');
    expect(endOfList()).toHaveFocus();
    expect(endOfList()).toBeEmptyDOMElement();
  });

  it('files it in the section it was typed under', async () => {
    const { api, settled } = await open();
    enterText(endOfSection(), 'pay rent tomorrow !!');
    await settled();

    expect(api.created).toEqual([{ ...TYPED, collectionId: here.id, sectionId: 'bills' }]);
    expect(rowOf(lists()[1], 'pay rent')).toHaveTextContent('!2');
  });

  it('takes the row away when a typed collection files it elsewhere', async () => {
    const { api, client, settled } = await open();
    client.setQueryData(['collection', away.id], { tasks: [] });
    enterText(endOfSection(), `pay rent tomorrow ${awayTag} !!`);
    await settled();

    expect(api.created).toEqual([{ ...TYPED, collectionId: away.id }]);
    expect(screen.queryByText('pay rent')).not.toBeInTheDocument();
    expect(screen.getByText('First task')).toBeInTheDocument();
    expect(client.getQueryState(['collection', away.id])?.isInvalidated).toBe(true);
  });

  it('brings the text back and drops the row when saving fails', async () => {
    const { api, settled } = await open();
    api.failNextCreate();
    enterText(endOfList(), 'pay rent tomorrow !!');
    await settled();

    expect(within(lists()[0]).queryByText('pay rent')).not.toBeInTheDocument();
    expect(endOfList()).toHaveTextContent('pay rent tomorrow !!');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not add task. Try again.: pay rent tomorrow !!');
  });

  it('keeps typing when the recognised words are clicked', async () => {
    const { api, settled } = await open();
    act(() => endOfSection().focus());
    typeText(endOfSection(), 'pay rent tomorrow');
    fireEvent.click(screen.getByRole('group', { name: 'Recognized in the text' }));
    await settled();

    expect(endOfSection()).toHaveFocus();
    expect(api.created).toEqual([]);
  });

  it('opens a note for a leading dash and leaves a dash inside a task alone', async () => {
    await open();
    typeText(endOfList(), 'pay rent');
    fireEvent.keyDown(endOfList(), { key: '-' });
    expect(within(lists()[0]).queryByRole('textbox')).not.toBeInTheDocument();

    typeText(endOfList(), '');
    fireEvent.keyDown(endOfList(), { key: '-' });
    expect(within(lists()[0]).getByRole('textbox')).toBeInTheDocument();
  });
});
