import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { typeText } from '../../test/editableText';
import { fakePlannerApi, HOME, label, section, task, WORK } from '../../test/fakePlannerApi';
import { openPage } from '../../test/renderPage';

vi.mock('../../utils/socket', () => ({ getSocketId: () => 'socket-1', getSocket: () => ({ on: vi.fn(), off: vi.fn() }) }));
vi.mock('../../utils/offlineQueue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/offlineQueue')>()),
  isOnline: () => true,
}));

const TODAY = '2026-12-22';
const TOMORROW = '2026-12-23';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 14, 5) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const day = (iso: string) => document.querySelector<HTMLElement>(`[data-day-date="${iso}"]`)!;
const rowOf = (iso: string, title: string) => within(day(iso)).queryByText(title)?.closest<HTMLElement>('[data-task-id]') ?? null;
const field = () => screen.getByRole('textbox', { name: 'Task title' });

const openTitle = (title: string) => fireEvent.keyDown(rowOf(TODAY, title)!, { key: 'Enter', shiftKey: true });

function edit(title: string, text: string) {
  openTitle(title);
  typeText(field(), text);
}

async function openDaily() {
  const api = fakePlannerApi({
    sections: [section('bills', 'Bills', HOME.id)],
    labels: [label('house')],
    tasks: [
      task('rent', 'pay rent', { dueDate: TODAY, sectionId: 'bills', labels: [label('house')] }),
      task('receipt', 'keep the receipt', { dueDate: TODAY, parentTaskId: 'rent', depth: 1, sectionId: 'bills' }),
      task('standup', 'Standup', { dueDate: TODAY, orderValue: 1000 }),
    ],
  });
  return { api, ...(await openPage('/daily/list')) };
}

describe('editing a title in the Daily list', () => {
  it('moves the row and its subtasks to a typed day, and leaves the next row alone', async () => {
    const { api, settled } = await openDaily();
    edit('pay rent', 'pay rent tomorrow at 9am !!');
    expect(within(day(TODAY)).getByRole('group', { name: 'Recognized in the text' })).toHaveTextContent('09:00');
    fireEvent.keyDown(field(), { key: 'Enter' });
    typeText(field(), 'next one');
    await settled();

    expect(api.updated).toEqual([expect.objectContaining({ id: 'rent', title: 'pay rent', dueDate: TOMORROW, dueTime: '09:00', priority: 2 })]);
    expect(rowOf(TODAY, 'pay rent')).not.toBeInTheDocument();
    expect(rowOf(TOMORROW, 'pay rent')).toHaveTextContent('!2');
    expect(rowOf(TOMORROW, 'pay rent')).toHaveTextContent('Home');
    expect(rowOf(TOMORROW, 'pay rent')).toHaveTextContent('Bills');
    expect(rowOf(TOMORROW, 'keep the receipt')).toBeInTheDocument();
    expect(within(day(TODAY)).getByRole('textbox', { name: 'Task title' })).toHaveTextContent('next one');
  });

  it('keeps the row on its day under the name of a typed collection', async () => {
    const { client, settled } = await openDaily();
    client.setQueryData(['collection', WORK.id], { tasks: [] });
    openTitle('pay rent');
    await settled();
    typeText(field(), 'pay rent @work');
    act(() => field().blur());
    await settled();

    for (const title of ['pay rent', 'keep the receipt']) {
      expect(rowOf(TODAY, title)).toHaveTextContent('Work');
      expect(rowOf(TODAY, title)).not.toHaveTextContent('Bills');
    }
    expect(client.getQueryState(['collection', WORK.id])?.isInvalidated).toBe(true);
  });

  it('shows the name of a typed collection that did not exist', async () => {
    const { settled } = await openDaily();
    openTitle('pay rent');
    await settled();
    typeText(field(), 'pay rent @Garden');
    act(() => field().blur());
    await settled();
    expect(rowOf(TODAY, 'pay rent')).toHaveTextContent('Garden');
  });

  it('keeps the tags of the task next to a typed one, though Daily does not load them', async () => {
    const { api, settled } = await openDaily();
    edit('pay rent', 'pay rent #bills');
    act(() => field().blur());
    await settled();

    expect(api.updated).toEqual([{ id: 'rent', title: 'pay rent', labelIds: ['label-house', 'label-bills'] }]);
    expect(rowOf(TODAY, 'pay rent')).toHaveTextContent('bills');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('sends one rename when only words changed', async () => {
    const { api, settled } = await openDaily();
    edit('pay rent', 'pay the rent');
    act(() => field().blur());
    await settled();

    expect(api.updated).toEqual([{ id: 'rent', title: 'pay the rent' }]);
    expect(rowOf(TODAY, 'pay the rent')).toBeInTheDocument();
  });

  it('puts the old title back and shows what was typed when saving fails', async () => {
    const { api, settled } = await openDaily();
    api.failNextUpdate();
    edit('pay rent', 'pay the rent tomorrow');
    act(() => field().blur());
    await settled();

    expect(rowOf(TODAY, 'pay rent')).toBeInTheDocument();
    expect(screen.queryByText('pay the rent')).not.toBeInTheDocument();
    expect(within(day(TODAY)).getByRole('alert')).toHaveTextContent('Could not save "pay the rent tomorrow". Try again.');
  });
});
