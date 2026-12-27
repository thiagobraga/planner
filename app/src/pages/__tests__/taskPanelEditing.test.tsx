import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useNoticeStore } from '../../stores/noticeStore';
import { useTaskDetailStore } from '../../stores/taskDetailStore';
import { fakePlannerApi, HOME, label, status, task, WORK } from '../../test/fakePlannerApi';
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
  useNoticeStore.setState({ notice: null });
  useTaskDetailStore.setState({ taskId: null, navigator: null, origin: null, focusRequest: 0, leaveGuard: null });
});

const RENT = '11111111-1111-4111-8111-111111111111';
const UPDATE = `PATCH /tasks/${RENT}`;
const MOVE = `${UPDATE}/move`;

const panel = () => screen.getByRole('complementary', { name: 'Task details' });
const value = (name: string | RegExp) => within(panel()).getByRole('button', { name });
const notice = () => useNoticeStore.getState().notice?.text;

async function openPanel(fields: Partial<ApiTask> = {}, others: ApiTask[] = []) {
  const api = fakePlannerApi({
    statuses: [status('todo', 'To do', 0), status('doing', 'Doing', 1), status('done', 'Done', 2)],
    completionStatusIds: { [HOME.id]: 'done' },
    labels: [label('bills'), label('house'), label('urgent')],
    tasks: [task(RENT, 'pay rent', { statusId: 'todo', labels: [label('house')], ...fields }), ...others],
  });
  const page = await openPage(`/collection/${HOME.id}?task=${RENT}`);
  await screen.findByRole('textbox', { name: 'Title' }, { timeout: 5000 });
  await page.settled();
  const press = async (element: HTMLElement) => {
    act(() => element.focus());
    act(() => element.click());
    await page.settled();
  };
  const choose = async (property: string | RegExp, option: string) => {
    await press(value(property));
    await press(within(panel()).getByRole('menuitemradio', { name: option }));
  };
  return { api, press, choose, ...page };
}

describe('changing a property in the details', () => {
  it.each([
    ['Priority When you can', 'P1', 'Priority !1', { request: UPDATE, body: { priority: 1 } }],
    ['Type Task', 'Event', 'Type Event', { request: UPDATE, body: { type: 'event' } }],
    ['Collection Home', 'Work', 'Collection Work', { request: MOVE, body: expect.objectContaining({ collectionId: WORK.id }) as unknown }],
    ['Status To do', 'Doing', 'Status Doing', { request: MOVE, body: expect.objectContaining({ statusId: 'doing', parentTaskId: null }) as unknown }],
  ])('%s to %s', async (before, option, after, sent) => {
    const { api, choose } = await openPanel();
    await choose(before, option);

    expect(api.writes).toEqual([sent]);
    expect(value(after)).toHaveFocus();
    expect(within(panel()).queryByRole('menu')).not.toBeInTheDocument();
  });

  it('marks the current value and saves nothing when it is chosen again', async () => {
    const { api, press, choose } = await openPanel({ priority: 2 });
    await press(value('Priority !2'));
    expect(within(panel()).getByRole('menuitemradio', { name: 'P2' })).toBeChecked();
    expect(within(panel()).getByRole('menuitemradio', { name: 'P1' })).not.toBeChecked();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await choose('Priority !2', 'P2');
    expect(api.writes).toEqual([]);
  });

  it('opens the empty status of a task that has none', async () => {
    const { choose } = await openPanel({ statusId: null });
    await choose('Status No status yet', 'Doing');
    expect(value('Status Doing')).toBeInTheDocument();
  });

  it('saves a repeat as soon as it is applied, and a deadline from its own screen', async () => {
    const { api, press } = await openPanel({ dueDate: '2026-12-22' });
    await press(value('Repeat Just once'));
    const repeat = within(panel()).getByRole('dialog', { name: 'Repeat' });
    fireEvent.click(within(repeat).getByRole('radio', { name: 'Every day' }));
    await press(within(repeat).getByRole('button', { name: 'Save' }));
    expect(api.writes.at(-1)).toEqual({ request: UPDATE, body: expect.objectContaining({ dueDate: '2026-12-22', recurrenceRule: { type: 'daily', interval: 1 } }) as unknown });

    await press(value('Deadline No rush'));
    const deadline = within(panel()).getByRole('dialog', { name: 'Deadline' });
    await press(within(deadline).getByRole('button', { name: 'Save' }));
    expect(api.writes.at(-1)).toEqual({ request: UPDATE, body: expect.objectContaining({ deadlineDate: '2026-12-22' }) as unknown });
    expect(value(/^Deadline .*22/)).toHaveFocus();
  });

  it('opens the date picker on the date', async () => {
    const { api, press } = await openPanel();
    await press(value('Date Someday'));
    await press(within(panel()).getByRole('button', { name: /^Tomorrow/ }));
    expect(api.writes).toEqual([{ request: UPDATE, body: expect.objectContaining({ dueDate: '2026-12-23' }) as unknown }]);
  });
});

describe('the status', () => {
  it('goes through complete for the completion status, so a repeating task comes back', async () => {
    const { api, choose } = await openPanel({ dueDate: '2026-12-22', recurrenceRule: { type: 'daily', interval: 1 } });
    await choose('Status To do', 'Done');
    expect(api.writes).toEqual([{ request: `POST /tasks/${RENT}/complete`, body: undefined }]);
    expect(api.tasks().map(({ dueDate, isCompleted }) => [dueDate, isCompleted])).toEqual([['2026-12-22', true], ['2026-12-23', false]]);
  });

  it('reopens a completed task sent to an open status', async () => {
    const { api, choose } = await openPanel({ statusId: 'done', isCompleted: true });
    await choose('Status Done', 'Doing');
    expect(api.writes).toEqual([{ request: MOVE, body: expect.objectContaining({ statusId: 'doing' }) as unknown }]);
    expect(within(panel()).getAllByRole('checkbox')[0]).not.toBeChecked();
  });

  it('keeps a subtask under its parent', async () => {
    const { api, choose } = await openPanel({ parentTaskId: 'move', depth: 1 }, [task('move', 'move house', { statusId: 'todo' })]);
    await choose('Status To do', 'Doing');
    expect(api.writes).toEqual([{
      request: MOVE,
      body: { parentTaskId: 'move', collectionId: HOME.id, statusId: 'doing', scope: { kind: 'status', collectionId: HOME.id, statusId: 'doing' }, position: Number.MAX_SAFE_INTEGER },
    }]);
  });
});

describe('the tags', () => {
  const tag = (name: string) => within(panel()).getByRole('checkbox', { name });
  const search = () => within(panel()).getByRole('textbox', { name: 'Search or create a tag' });
  const labelSets = (writes: { request: string; body: unknown }[]) => writes.filter(({ request }) => request === UPDATE).map(({ body }) => (body as { labelIds: string[] }).labelIds);

  it('keeps both of two quick changes', async () => {
    const { api, press, settled } = await openPanel();
    await press(value('Tags house'));
    expect(tag('house')).toBeChecked();
    act(() => {
      tag('bills').click();
      tag('urgent').click();
    });
    await settled();

    expect(labelSets(api.writes)).toEqual([['label-bills', 'label-house'], ['label-bills', 'label-house', 'label-urgent']]);
    expect(tag('bills')).toBeChecked();
    expect(tag('urgent')).toBeChecked();
    expect(value('Tags bills house urgent')).toBeInTheDocument();
  });

  it('keeps a tag another session added since the details were loaded', async () => {
    const { api, press } = await openPanel();
    await press(value('Tags house'));
    api.changeTask(RENT, { labels: [label('house'), label('urgent')] });
    await press(tag('bills'));
    expect(labelSets(api.writes)).toEqual([['label-bills', 'label-house', 'label-urgent']]);
    expect(value('Tags bills house urgent')).toBeInTheDocument();
  });

  it('creates a tag that does not exist and puts it on the task', async () => {
    const { api, press } = await openPanel();
    await press(value('Tags house'));
    fireEvent.change(search(), { target: { value: 'follow-up' } });
    await press(within(panel()).getByRole('button', { name: 'Create tag "follow_up"' }));

    expect(api.writes.map(({ request }) => request)).toEqual(['POST /labels', UPDATE]);
    expect(value('Tags house follow_up')).toBeInTheDocument();
    expect(search()).toHaveValue('');
    expect(search()).toHaveFocus();
  });

  it('does not offer to create a tag that exists or whose name is refused', async () => {
    const { press } = await openPanel();
    await press(value('Tags house'));
    fireEvent.change(search(), { target: { value: 'HOUSE' } });
    expect(tag('house')).toBeInTheDocument();
    expect(within(panel()).queryByRole('button', { name: /Create tag/ })).not.toBeInTheDocument();
    for (const refused of ['two words', 'a'.repeat(61), 'é!']) {
      fireEvent.change(search(), { target: { value: refused } });
      expect(within(panel()).queryByRole('button', { name: /Create tag/ })).not.toBeInTheDocument();
      expect(within(panel()).getByText(/letters, numbers and _/)).toBeInTheDocument();
    }
  });
});

describe('when a change cannot be saved', () => {
  it('goes back with a notice, while a change of another property stays', async () => {
    const { api, choose, settled } = await openPanel({ priority: 3 });
    const release = api.hold(UPDATE);
    api.failNext(UPDATE);
    await choose('Priority !3', 'P1');
    await choose('Type Task', 'Note');
    expect(value('Priority !1')).toBeInTheDocument();
    release();
    await settled();

    expect(value('Priority !3')).toBeInTheDocument();
    expect(value('Type Note')).toBeInTheDocument();
    expect(notice()).toBe('Could not change the priority. The previous one was restored.');
    expect(api.tasks()[0]).toMatchObject({ priority: 3, type: 'note' });
  });

  it('takes back only the tag that failed', async () => {
    const { api, press, settled } = await openPanel();
    await press(value('Tags house'));
    api.failNext(UPDATE);
    act(() => {
      within(panel()).getByRole('checkbox', { name: 'bills' }).click();
      within(panel()).getByRole('checkbox', { name: 'urgent' }).click();
    });
    await settled();
    expect(value('Tags house urgent')).toBeInTheDocument();
    expect(notice()).toBe('Could not change the tags. The previous ones were restored.');
  });
});

describe('with the keyboard only', () => {
  const key = (name: string) => fireEvent.keyDown(document.activeElement!, { key: name });

  it('opens on the current option, moves with the arrows and gives focus back on Escape', async () => {
    const { press } = await openPanel({ priority: 2 });
    await press(value('Priority !2'));
    expect(within(panel()).getByRole('menuitemradio', { name: 'P2' })).toHaveFocus();
    key('ArrowDown');
    expect(within(panel()).getByRole('menuitemradio', { name: 'P3' })).toHaveFocus();
    key('Escape');
    expect(within(panel()).queryByRole('menu')).not.toBeInTheDocument();
    expect(value('Priority !2')).toHaveFocus();
    expect(panel()).toBeInTheDocument();
  });

  it('searches, turns on and leaves the tags', async () => {
    const { settled, press } = await openPanel();
    await press(value('Tags house'));
    expect(document.activeElement).toHaveAccessibleName('Search or create a tag');
    fireEvent.change(document.activeElement!, { target: { value: 'bills' } });
    key('Enter');
    await settled();
    expect(within(panel()).getByRole('checkbox', { name: 'bills' })).toBeChecked();
    key('ArrowDown');
    expect(within(panel()).getByRole('checkbox', { name: 'bills' })).toHaveFocus();
    key('Escape');
    expect(value('Tags bills house')).toHaveFocus();
  });

  it('goes to the first match of a partial name on Enter, and changes no tag', async () => {
    const { api, settled, press } = await openPanel();
    await press(value('Tags house'));
    fireEvent.change(document.activeElement!, { target: { value: 'hou' } });
    key('Enter');
    await settled();
    expect(within(panel()).getByRole('checkbox', { name: 'house' })).toHaveFocus();
    expect(within(panel()).getByRole('checkbox', { name: 'house' })).toBeChecked();
    expect(api.writes).toEqual([]);
  });

  it('closes the repeat screen it opened on, without showing the date first', async () => {
    const { press } = await openPanel();
    await press(value('Repeat Just once'));
    key('Escape');
    expect(within(panel()).queryByRole('dialog')).not.toBeInTheDocument();
    expect(value('Repeat Just once')).toHaveFocus();
  });
});
