import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { typeText } from '../../test/editableText';
import { fakePlannerApi, HOME, task, WORK } from '../../test/fakePlannerApi';
import { addField, enterText, openPage } from '../../test/renderPage';

vi.mock('../../utils/socket', () => ({ getSocketId: () => 'socket-1', getSocket: () => ({ on: vi.fn(), off: vi.fn() }) }));
vi.mock('../../utils/offlineQueue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/offlineQueue')>()),
  isOnline: () => true,
}));

const TODAY = '2026-12-22';
const TOMORROW = '2026-12-23';

const day = (iso: string) => document.querySelector<HTMLElement>(`[data-day-date="${iso}"]`)!;
const rowOf = (iso: string, title: string) => within(day(iso)).queryByText(title)?.closest<HTMLElement>('[data-task-id]') ?? null;

async function openDaily() {
  const api = fakePlannerApi({ tasks: [task('standup', 'Standup', { dueDate: TODAY, orderValue: 1000 })] });
  return { api, ...(await openPage('/daily/list')) };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 14, 5) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('typing a task into the Daily list', () => {
  it('asks for the names it can recognise when a field gets focus, not with the page', async () => {
    const { api, focus } = await openDaily();
    const lookups = () => api.requests.filter((request) => /collections|labels/.test(request));
    expect(lookups()).toEqual([]);

    await focus(addField(day(TODAY)));
    expect(lookups().sort()).toEqual(['GET /collections', 'GET /labels']);
  });

  it('saves every typed field on the day and shows them on the row', async () => {
    const { api, settled, focus } = await openDaily();
    const field = addField(day(TODAY));
    await focus(field);
    typeText(field, 'pay rent @work !! 9am');
    expect(within(day(TODAY)).getByRole('group', { name: 'Recognized in the text' })).toHaveTextContent('Work');
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(rowOf(TODAY, 'pay rent')).toBeInTheDocument();
    await settled();

    expect(api.created).toEqual([
      expect.objectContaining({ title: 'pay rent', dueDate: TODAY, dueTime: '09:00', priority: 2, collectionId: WORK.id }),
    ]);
    const row = rowOf(TODAY, 'pay rent');
    expect(row).toHaveTextContent('!2');
    expect(row).toHaveTextContent('Work');
    expect(field).toHaveFocus();
    expect(field).toBeEmptyDOMElement();
  });

  it('shows the name of a typed collection that did not exist', async () => {
    const { settled, focus } = await openDaily();
    const field = addField(day(TODAY));
    await focus(field);
    enterText(field, 'buy seeds @Garden');
    await settled();
    expect(rowOf(TODAY, 'buy seeds')).toHaveTextContent('Garden');
  });

  it('files it under a typed day instead', async () => {
    const { api, settled, focus } = await openDaily();
    const field = addField(day(TODAY));
    await focus(field);
    enterText(field, 'pay rent tomorrow @home !!');
    await settled();

    expect(rowOf(TODAY, 'pay rent')).not.toBeInTheDocument();
    expect(rowOf(TOMORROW, 'pay rent')).toHaveTextContent('Home');
    expect(api.created).toEqual([expect.objectContaining({ title: 'pay rent', dueDate: TOMORROW, priority: 2, collectionId: HOME.id })]);
  });

  it('shows it nowhere when the typed day is not on screen', async () => {
    const { api, settled } = await openDaily();
    enterText(addField(day(TODAY)), 'pay rent in 30 days p1');
    await settled();

    expect(api.created).toEqual([expect.objectContaining({ title: 'pay rent', dueDate: '2027-01-21', priority: 1 })]);
    expect(screen.queryByText('pay rent')).not.toBeInTheDocument();
  });

  it('starts from the day it was typed under', async () => {
    const { api, settled } = await openDaily();
    enterText(addField(day(TOMORROW)), 'pay rent !!');
    await settled();

    expect(api.created).toEqual([expect.objectContaining({ title: 'pay rent', dueDate: TOMORROW, priority: 2 })]);
    expect(rowOf(TOMORROW, 'pay rent')).toHaveTextContent('!2');
  });

  it('brings the text back and drops the row when saving fails', async () => {
    const { api, settled } = await openDaily();
    const field = addField(day(TODAY));
    api.failNextCreate();
    enterText(field, 'pay rent tomorrow !!');
    await settled();

    expect(rowOf(TODAY, 'pay rent')).not.toBeInTheDocument();
    expect(field).toHaveTextContent('pay rent tomorrow !!');
    expect(within(day(TODAY)).getByRole('alert')).toHaveTextContent('Could not add task');
  });

  it('opens a note for a leading dash', async () => {
    await openDaily();
    fireEvent.keyDown(addField(day(TODAY)), { key: '-' });
    expect(within(within(day(TODAY)).getByRole('list')).getByRole('textbox')).toBeInTheDocument();
  });

  it('saves a new row between the others on its day, or on a typed one', async () => {
    const { api, settled } = await openDaily();
    const newRow = () => within(within(day(TODAY)).getByRole('list')).getByRole('textbox', { name: 'Task title' });
    fireEvent.keyDown(rowOf(TODAY, 'Standup')!, { key: 'Enter' });
    await settled();
    enterText(newRow(), 'pay rent @work !!');
    await settled();
    expect(rowOf(TODAY, 'pay rent')).toHaveTextContent('Work');

    enterText(newRow(), 'call anna tomorrow p1');
    await settled();
    expect(rowOf(TODAY, 'call anna')).not.toBeInTheDocument();
    expect(rowOf(TOMORROW, 'call anna')).toHaveTextContent('!1');
    expect(newRow()).toHaveFocus();

    expect(api.created).toEqual([
      expect.objectContaining({ title: 'pay rent', dueDate: TODAY, priority: 2, collectionId: WORK.id }),
      expect.objectContaining({ title: 'call anna', dueDate: TOMORROW, priority: 1 }),
    ]);
  });

  it('keeps a new row under its parent when the typed collection is the one of the parent', async () => {
    const api = fakePlannerApi({
      tasks: [
        task('move', 'Move house', { dueDate: TODAY }),
        task('boxes', 'Buy boxes', { dueDate: TODAY, parentTaskId: 'move', depth: 1, orderValue: 1000 }),
      ],
    });
    const { settled } = await openPage('/daily/list');
    const newRow = () => within(within(day(TODAY)).getByRole('list')).getByRole('textbox', { name: 'Task title' });
    fireEvent.keyDown(rowOf(TODAY, 'Buy boxes')!, { key: 'Enter' });
    await settled();
    enterText(newRow(), 'pay rent @home !!');
    await settled();

    expect(api.created).toEqual([expect.objectContaining({ title: 'pay rent', parentTaskId: 'move', depth: 1, collectionId: HOME.id })]);
  });
});
