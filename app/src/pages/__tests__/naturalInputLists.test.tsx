import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { typeText } from '../../test/editableText';
import { fakePlannerApi, HOME, INBOX, section, task, WORK } from '../../test/fakePlannerApi';
import { enterText, openPage } from '../../test/renderPage';
import type { ApiCollection } from '../../types/api';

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
  { page: 'the Inbox', path: '/inbox', here: INBOX, away: WORK, typedAway: '@work' },
  { page: 'a collection', path: `/collection/${HOME.id}`, here: HOME, away: WORK, typedAway: '@work' },
])('typing a task into the list of $page', ({ path, here, away, typedAway }) => {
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
    typeText(endOfList(), `pay rent tomorrow @${here.name.toLowerCase()} !!`);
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
    enterText(endOfSection(), `pay rent tomorrow ${typedAway} !!`);
    await settled();

    expect(api.created).toEqual([{ ...TYPED, collectionId: away.id }]);
    expect(screen.queryByText('pay rent')).not.toBeInTheDocument();
    expect(screen.getByText('First task')).toBeInTheDocument();
    expect(client.getQueryState(['collection', away.id])?.isInvalidated).toBe(true);
  });

  it('creates a typed collection and tag that do not exist yet, and files the task there', async () => {
    const { api, client, settled, focus } = await open();
    await focus(endOfList());
    enterText(endOfList(), 'buy seeds @Garden #errand');
    await settled();

    const writes = api.requests.filter((request) => request.startsWith('POST'));
    expect(writes).toEqual(['POST /labels', 'POST /collections', 'POST /tasks']);
    expect(api.created).toEqual([expect.objectContaining({ title: 'buy seeds', collectionId: 'col-Garden', labelIds: ['label-errand'] })]);
    expect(screen.queryByText('buy seeds')).not.toBeInTheDocument();
    expect(client.getQueryData<ApiCollection[]>(['collections'])?.map(({ name }) => name)).toContain('Garden');

    enterText(endOfList(), 'buy pots @garden #errand');
    await settled();
    expect(api.requests.filter((request) => request.startsWith('POST'))).toEqual([...writes, 'POST /tasks']);
    expect(api.created[1]).toMatchObject({ title: 'buy pots', collectionId: 'col-Garden', labelIds: ['label-errand'] });
  });

  it('brings the text back and adds nothing when the collection cannot be created', async () => {
    const { api, settled } = await open();
    api.failNextCollection();
    enterText(endOfList(), 'buy seeds @Garden');
    await settled();

    expect(api.created).toEqual([]);
    expect(within(lists()[0]).queryByText('buy seeds')).not.toBeInTheDocument();
    expect(endOfList()).toHaveTextContent('buy seeds @Garden');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not add task. Try again.: buy seeds @Garden');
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
    const { api, settled } = await open();
    typeText(endOfList(), 'pay rent');
    fireEvent.keyDown(endOfList(), { key: '-' });
    expect(within(lists()[0]).queryByRole('textbox')).not.toBeInTheDocument();

    typeText(endOfList(), '');
    fireEvent.keyDown(endOfList(), { key: '-' });
    const note = within(lists()[0]).getByRole('textbox');
    typeText(note, 'bring the receipt');
    act(() => note.blur());
    await settled();

    expect(api.created).toEqual([expect.objectContaining({ title: 'bring the receipt', type: 'note' })]);
  });

  describe('in a new row between the others', () => {
    const newRow = () => within(lists()[0]).getByRole('textbox', { name: 'Task title' });
    const openRowBelow = (title: string) => fireEvent.keyDown(rowOf(lists()[0], title), { key: 'Enter' });

    it('saves every typed field at that spot and opens the next row', async () => {
      const { api, settled } = await open();
      openRowBelow('First task');
      expect(newRow()).toHaveFocus();
      typeText(newRow(), 'pay rent tomorrow !!');
      expect(within(lists()[0]).getByRole('group', { name: 'Recognized in the text' })).toBeInTheDocument();
      fireEvent.keyDown(newRow(), { key: 'Enter' });
      await settled();

      expect(api.created).toEqual([{ ...TYPED, collectionId: here.id, type: 'task', depth: 0, orderValue: 1000 }]);
      expect(rowOf(lists()[0], 'pay rent')).toHaveTextContent('!2');
      expect(newRow()).toBeEmptyDOMElement();
      expect(newRow()).toHaveFocus();
    });

    it('takes the row away when it lands elsewhere, without touching the next one', async () => {
      const { api, settled } = await open();
      openRowBelow('First task');
      enterText(newRow(), `pay rent tomorrow ${typedAway} !!`);
      typeText(newRow(), 'call anna');
      await settled();

      expect(api.created).toEqual([{ ...TYPED, collectionId: away.id, type: 'task' }]);
      expect(screen.queryByText('pay rent')).not.toBeInTheDocument();
      expect(newRow()).toHaveTextContent('call anna');
    });

    it('keeps the note marker and saves when the row loses focus', async () => {
      const { api, settled } = await open();
      openRowBelow('First task');
      fireEvent.keyDown(newRow(), { key: '-' });
      typeText(newRow(), 'bring the receipt');
      act(() => newRow().blur());
      await settled();

      expect(api.created).toEqual([expect.objectContaining({ title: 'bring the receipt', type: 'note' })]);
      expect(within(lists()[0]).queryByRole('textbox')).not.toBeInTheDocument();
    });

    it.each(['Escape', 'Enter'])('leaves nothing behind when it is closed empty with %s', async (key) => {
      const { api, settled } = await open();
      openRowBelow('First task');
      fireEvent.keyDown(newRow(), { key });
      await settled();

      expect(api.created).toEqual([]);
      expect(within(lists()[0]).getAllByRole('listitem')).toHaveLength(1);
    });

    it('drops the text on Escape', async () => {
      const { api, settled } = await open();
      openRowBelow('First task');
      typeText(newRow(), 'pay rent');
      fireEvent.keyDown(newRow(), { key: 'Escape' });
      await settled();

      expect(api.created).toEqual([]);
      expect(screen.queryByText('pay rent')).not.toBeInTheDocument();
    });
  });
});
