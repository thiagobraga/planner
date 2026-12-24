import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { typeText } from '../../test/editableText';
import { fakePlannerApi, HOME, section, status, WORK } from '../../test/fakePlannerApi';
import { addField, enterText, openPage } from '../../test/renderPage';
import type { BoardViewSettings } from '../../types/api';

vi.mock('../../utils/socket', () => ({ getSocketId: () => 'socket-1', getSocket: () => ({ on: vi.fn(), off: vi.fn() }) }));
vi.mock('../../utils/offlineQueue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/offlineQueue')>()),
  isOnline: () => true,
}));

const SENTENCE = 'pay rent tomorrow @home !!';
const TYPED = { title: 'pay rent', dueDate: '2026-12-23', priority: 2, collectionId: HOME.id };

const column = (id: string) => document.querySelector<HTMLElement>(`[data-column-id="${id}"]`)!;
const cards = (id: string) => within(column(id)).queryAllByText('pay rent').length;

async function openBoard(mode: BoardViewSettings) {
  const api = fakePlannerApi({
    statuses: [status('todo', 'Todo', 0), status('doing', 'Doing', 1)],
    sections: [section('bills', 'Bills', HOME.id)],
    preferences: { boardViewModes: { [HOME.id]: { layout: 'columns', ...mode } } },
  });
  return { api, ...(await openPage(`/collection/${HOME.id}`)) };
}

describe('typing a task into a board column', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 14, 5) });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('saves every typed field under the status of the column', async () => {
    const { api } = await openBoard({ groupBy: 'status' });
    const field = addField(column('status:doing'));
    act(() => field.focus());
    typeText(field, SENTENCE);
    expect(within(column('status:doing')).getByRole('group', { name: 'Recognized in the text' })).toHaveTextContent('Home');
    fireEvent.keyDown(field, { key: 'Enter' });

    await waitFor(() => expect(cards('status:doing')).toBe(1));
    expect(api.created).toEqual([TYPED]);
    expect(cards('status:todo')).toBe(0);
    expect(field).toBeEmptyDOMElement();
    expect(field).toHaveFocus();
  });

  it('saves it in the section of the column', async () => {
    const { api } = await openBoard({ groupBy: 'section' });
    enterText(addField(column('section:bills')), SENTENCE);

    await waitFor(() => expect(cards('section:bills')).toBe(1));
    expect(api.created).toEqual([{ ...TYPED, sectionId: 'bills' }]);
  });

  it('gives it the priority of the column', async () => {
    const { api } = await openBoard({ groupBy: 'priority' });
    enterText(addField(column('priority:3')), 'pay rent tomorrow');

    await waitFor(() => expect(cards('priority:3')).toBe(1));
    expect(api.created).toEqual([{ ...TYPED, priority: 3 }]);
  });

  it('shows it in the column of a typed priority instead', async () => {
    const { api } = await openBoard({ groupBy: 'priority' });
    enterText(addField(column('priority:3')), 'pay rent tomorrow p1');

    await waitFor(() => expect(cards('priority:1')).toBe(1));
    expect(cards('priority:3')).toBe(0);
    expect(api.created).toEqual([{ ...TYPED, priority: 1 }]);
  });

  it('shows it in no column when a typed collection takes it away', async () => {
    const { api, settled } = await openBoard({ groupBy: 'status' });
    enterText(addField(column('status:doing')), 'pay rent tomorrow @work !!');

    await waitFor(() => expect(api.created).toEqual([{ ...TYPED, collectionId: WORK.id }]));
    await settled();
    expect(screen.queryByText('pay rent')).not.toBeInTheDocument();
    expect(api.requests).not.toContain('PATCH /tasks/created-1/move');
  });

  it('brings the text back with an error line when saving fails', async () => {
    const { api } = await openBoard({ groupBy: 'status' });
    const field = addField(column('status:doing'));
    api.failNextCreate();
    enterText(field, SENTENCE);

    expect(await within(column('status:doing')).findByRole('alert')).toHaveTextContent(`Could not add task. Try again.: ${SENTENCE}`);
    expect(field).toHaveTextContent(SENTENCE);

    fireEvent.keyDown(field, { key: 'Enter' });
    await waitFor(() => expect(cards('status:doing')).toBe(1));
    expect(within(column('status:doing')).queryByRole('alert')).not.toBeInTheDocument();
  });

  describe('as cards', () => {
    const openEditor = (columnId: string) => {
      fireEvent.click(within(column(columnId)).getByRole('button', { name: 'New task…' }));
      return within(column(columnId)).getByRole('textbox', { name: 'Task title' });
    };

    it('saves every typed field from the card editor and closes it', async () => {
      const { api } = await openBoard({ groupBy: 'status', style: 'cards' });
      typeText(openEditor('status:doing'), SENTENCE);
      fireEvent.click(within(column('status:doing')).getByRole('button', { name: 'Save' }));

      await waitFor(() => expect(cards('status:doing')).toBe(1));
      expect(api.created).toEqual([TYPED]);
      await waitFor(() => expect(within(column('status:doing')).queryByRole('textbox')).not.toBeInTheDocument());
    });

    it('stays open for a task typed while the last one was being saved', async () => {
      await openBoard({ groupBy: 'status', style: 'cards' });
      const field = openEditor('status:doing');
      enterText(field, SENTENCE);
      typeText(field, 'call anna');

      await waitFor(() => expect(cards('status:doing')).toBe(1));
      expect(field).toHaveTextContent('call anna');
      expect(within(column('status:doing')).getByRole('button', { name: 'Save' })).toBeEnabled();
    });

    it('keeps the text and says so when saving fails', async () => {
      const { api } = await openBoard({ groupBy: 'status', style: 'cards' });
      const field = openEditor('status:doing');
      api.failNextCreate();
      enterText(field, SENTENCE);

      expect(await within(column('status:doing')).findByRole('alert')).toHaveTextContent('Could not add task');
      expect(field).toHaveTextContent(SENTENCE);
    });
  });
});

describe('typing a task into the Daily board', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 14, 5) });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('saves every typed field on the day of the column', async () => {
    const api = fakePlannerApi();
    const { settled, focus } = await openPage('/daily/columns');
    const field = addField(column('day:2026-12-24'));
    await focus(field);
    enterText(field, 'pay rent @work !! 9am');
    await settled();

    expect(cards('day:2026-12-24')).toBe(1);
    expect(api.created).toEqual([
      expect.objectContaining({ title: 'pay rent', dueDate: '2026-12-24', dueTime: '09:00', priority: 2, collectionId: WORK.id }),
    ]);
  });

  it('shows it on a typed day instead', async () => {
    const api = fakePlannerApi();
    const { settled, focus } = await openPage('/daily/columns');
    const field = addField(column('day:2026-12-22'));
    await focus(field);
    enterText(field, 'pay rent tomorrow @home !!');
    await settled();

    expect(cards('day:2026-12-23')).toBe(1);
    expect(cards('day:2026-12-22')).toBe(0);
    expect(api.created).toEqual([expect.objectContaining(TYPED)]);
  });
});
