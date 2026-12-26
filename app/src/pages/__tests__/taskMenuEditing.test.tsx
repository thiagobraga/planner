import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CustomField } from '../../contracts/customField';
import { useNoticeStore } from '../../stores/noticeStore';
import { useTaskDetailStore } from '../../stores/taskDetailStore';
import { customField, fieldValue } from '../../test/customFields';
import { fakePlannerApi, HOME, INBOX, label, status, task, WORK } from '../../test/fakePlannerApi';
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

const TODAY = '2026-12-22';
const UPDATE = 'PATCH /tasks/water';
const MOVE = `${UPDATE}/move`;
const PAGES = [
  { page: 'Collections', path: `/collection/${HOME.id}`, home: HOME.id },
  { page: 'Daily', path: '/daily/list', home: HOME.id },
  { page: 'Inbox', path: '/inbox', home: INBOX.id },
];

const row = () => screen.getAllByText('water plants').map((el) => el.closest<HTMLElement>('[data-task-id]')).find(Boolean)!;
const item = (name: string | RegExp) => screen.getByRole('menuitem', { name });
const option = (name: string) => screen.getByRole('menuitemradio', { name });
const key = (name: string) => fireEvent.keyDown(document.activeElement!, { key: name });

async function openMenu(path: string, home: string, fields: Partial<ApiTask> = {}, customFields: CustomField[] = []) {
  const api = fakePlannerApi({
    statuses: [status('todo', 'To do', 0, home), status('doing', 'Doing', 1, home), status('done', 'Done', 2, home)],
    completionStatusIds: { [home]: 'done' },
    customFields,
    labels: [label('garden'), label('house')],
    tasks: [task('water', 'water plants', { collectionId: home, dueDate: TODAY, statusId: 'todo', labels: [label('house')], ...fields })],
  });
  const page = await openPage(path);
  const press = async (element: HTMLElement) => {
    act(() => element.click());
    await page.settled();
  };
  const open = async () => {
    fireEvent.contextMenu(row());
    await page.settled();
  };
  await open();
  return { api, press, open, ...page };
}

describe.each(PAGES)('the task menu on $page', ({ path, home }) => {
  it.each([
    ['Priority', 'P1', { request: UPDATE, body: { priority: 1 } }],
    ['Type', 'Note', { request: UPDATE, body: { type: 'note' } }],
    ['Collection', 'Work', { request: MOVE, body: expect.objectContaining({ collectionId: WORK.id }) as unknown }],
    ['Status', 'Doing', { request: MOVE, body: expect.objectContaining({ statusId: 'doing' }) as unknown }],
    ['Status', 'Done', { request: 'POST /tasks/water/complete', body: undefined }],
  ])('changes %s to %s', async (property, choice, sent) => {
    const { api, press } = await openMenu(path, home);
    await press(item(property));
    await press(option(choice));
    expect(api.writes).toEqual([sent]);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('marks the values the task has', async () => {
    const { press } = await openMenu(path, home, { priority: 2 });
    for (const [property, current] of [['Status', 'To do'], ['Type', 'Task'], ['Priority', 'P2'], ['Collection', home === HOME.id ? 'Home' : 'No collection']]) {
      await press(item(property));
      expect(screen.getAllByRole('menuitemradio', { checked: true })).toEqual([option(current)]);
    }
  });

  it('changes tags without closing, and keeps the ones the row does not know', async () => {
    const { api, press } = await openMenu(path, home);
    await press(item('Tags'));
    expect(screen.getByRole('checkbox', { name: 'house' })).toBeChecked();
    await press(screen.getByRole('checkbox', { name: 'garden' }));

    expect(api.writes).toEqual([{ request: UPDATE, body: { labelIds: ['label-garden', 'label-house'] } }]);
    expect(screen.getByRole('checkbox', { name: 'garden' })).toBeChecked();
  });

  it('shows the change at once and takes it back with a notice when it fails', async () => {
    const { api, press, settled } = await openMenu(path, home);
    const release = api.hold(UPDATE);
    api.failNext(UPDATE);
    await press(item('Priority'));
    await press(option('P1'));
    expect(row()).toHaveTextContent('!1');
    release();
    await settled();
    expect(row()).not.toHaveTextContent('!1');
    expect(useNoticeStore.getState().notice?.text).toBe('Could not change the priority. The previous one was restored.');
  });
});

describe('the order of the task menu', () => {
  const names = () => screen.getAllByRole('menuitem').map(({ textContent }) => textContent);

  it('puts the properties between the copies and the rows around it', async () => {
    await openMenu(PAGES[0].path, HOME.id);
    expect(names()).toEqual([
      'Open details', 'Open full page', 'Complete', 'Move to Doing', 'Copy link', 'Copy ID',
      'Status', 'Collection', 'Type', 'Set date', 'Priority', 'Tags', 'Custom fields',
      'Add above', 'Add below', 'Indent', 'Unindent', 'Delete',
    ]);
  });

  it('leaves completing and the next stage out for a note, which still has a status', async () => {
    await openMenu(PAGES[0].path, HOME.id, { type: 'note' });
    expect(names()).not.toContain('Complete');
    expect(names()).not.toContain('Move to Doing');
    expect(names()).toContain('Status');
  });
});

describe('the task menu with the keyboard only', () => {
  it('opens Priority, moves to an option and chooses it', async () => {
    const { api, settled } = await openMenu(PAGES[1].path, HOME.id);
    const highlighted = () => document.getElementById(document.activeElement!.getAttribute('aria-activedescendant')!);
    while (highlighted()?.textContent !== 'Priority') key('ArrowDown');
    key('ArrowRight');
    key('ArrowDown');
    expect(highlighted()).toHaveTextContent('P2');
    key('Enter');
    await settled();
    expect(api.writes).toEqual([{ request: UPDATE, body: { priority: 2 } }]);
  });

  it('closes one layer at a time from the tags', async () => {
    const { press } = await openMenu(PAGES[0].path, HOME.id);
    await press(item('Tags'));
    expect(document.activeElement).toHaveAccessibleName('Search or create a tag');
    key('Escape');
    expect(screen.queryByRole('checkbox', { name: 'house' })).not.toBeInTheDocument();
    expect(item('Tags')).toBeInTheDocument();
    expect(screen.getByRole('menu')).toHaveFocus();
    key('Escape');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});

describe('the custom fields in the task menu', () => {
  const PR = customField({ collectionId: HOME.id });
  const fields = () => screen.getByRole('group', { name: 'Custom fields' });
  const button = (name: string) => within(fields()).getByRole('button', { name });

  it('adds a value, and lists it to be changed', async () => {
    const { api, press, settled } = await openMenu(PAGES[0].path, HOME.id, {}, [PR]);
    await press(item('Custom fields'));
    await press(button('Add field'));
    await press(button('PR'));
    fireEvent.change(within(fields()).getByRole('textbox', { name: 'Value' }), { target: { value: '707' } });
    await press(button('Save'));
    await settled();
    expect(api.writes).toEqual([{ request: 'POST /tasks/water/fields', body: expect.objectContaining({ fieldId: 'field-pr', value: '707' }) as unknown }]);
    expect(button('PR 707')).toHaveFocus();
  });

  it('confirms deleting a field above the menu, and Escape leaves only the confirmation', async () => {
    const saved = fieldValue({ collectionId: HOME.id, value: '707' });
    const { api, press } = await openMenu(PAGES[0].path, HOME.id, { fields: [saved] }, [PR]);
    await press(item('Custom fields'));
    await press(button('PR 707'));
    await press(button('Delete field'));
    fireEvent.pointerDown(screen.getByRole('dialog'));
    key('Escape');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button('Delete field')).toHaveFocus();

    await press(button('Delete field'));
    await press(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete field' }));
    expect(api.writes.map(({ request }) => request)).toEqual(['DELETE /custom-fields/field-pr']);
    expect(button('Add field')).toBeInTheDocument();
    expect(within(fields()).queryByRole('button', { name: 'PR 707' })).not.toBeInTheDocument();
  });

  it('goes back from a form to the list, then to the menu', async () => {
    const { press } = await openMenu(PAGES[0].path, HOME.id);
    await press(item('Custom fields'));
    expect(within(fields()).getByRole('button', { name: 'Add field' })).toHaveFocus();
    await press(within(fields()).getByRole('button', { name: 'Add field' }));
    expect(within(fields()).queryByRole('button', { name: 'Add field' })).not.toBeInTheDocument();
    act(() => within(fields()).getAllByRole('button')[0].focus());
    key('Escape');
    expect(within(fields()).getByRole('button', { name: 'Add field' })).toHaveFocus();
    key('Escape');
    expect(screen.queryByRole('group', { name: 'Custom fields' })).not.toBeInTheDocument();
    expect(item('Custom fields')).toBeInTheDocument();
  });
});
