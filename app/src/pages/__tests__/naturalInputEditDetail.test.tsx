import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { taskDetailQueryKey } from '../../api/detailKeys';
import type { TaskDetailDto } from '../../contracts/taskDetail';
import { useTaskDetailStore } from '../../stores/taskDetailStore';
import { typeText } from '../../test/editableText';
import { fakePlannerApi, HOME, label, task } from '../../test/fakePlannerApi';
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
  useTaskDetailStore.setState({ taskId: null, navigator: null, origin: null, focusRequest: 0, leaveGuard: null });
});

const RENT = '11111111-1111-4111-8111-111111111111';

const panel = () => screen.getByRole('complementary', { name: 'Task details' });
const title = () => within(panel()).getByRole('textbox', { name: 'Title' });
const listRow = (name: string) => screen.queryAllByText(name).map((el) => el.closest('[data-task-id]')).find(Boolean) ?? null;

function type(text: string) {
  act(() => title().focus());
  typeText(title(), text);
}

async function openPanel() {
  const api = fakePlannerApi({
    labels: [label('house'), label('bills')],
    tasks: [task(RENT, 'pay rent', { labels: [label('house')] }), task('call', 'call ana', { orderValue: 1000 })],
  });
  const page = await openPage(`/collection/${HOME.id}?task=${RENT}`);
  await screen.findByRole('textbox', { name: 'Title' }, { timeout: 5000 });
  await screen.findByRole('textbox', { name: 'Description' });
  const leave = async () => {
    act(() => title().blur());
    await page.settled();
  };
  return { api, leave, ...page };
}

describe('editing the title in the detail panel', () => {
  it('saves the fields typed into it, next to the tags the task has, and shows them in the list too', async () => {
    const { api, leave } = await openPanel();
    type('pay rent tomorrow at 9am !! #bills');
    expect(within(panel()).getByRole('group', { name: 'Recognized in the text' })).toHaveTextContent('09:00');
    await leave();

    expect(api.updated).toEqual([
      expect.objectContaining({
        id: RENT, title: 'pay rent', dueDate: '2026-12-23', dueTime: '09:00', priority: 2, labelIds: ['label-house', 'label-bills'],
      }),
    ]);
    expect(title()).toHaveTextContent(/^pay rent$/);
    expect(listRow('pay rent')).toHaveTextContent('!2');
    expect(listRow('pay rent')).toHaveTextContent('house');
    expect(listRow('pay rent')).toHaveTextContent('bills');
  });

  it('keeps the tags of the edit before it while the panel is still reading them', async () => {
    const { api, settled } = await openPanel();
    const answer = fetch;
    let release = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url.endsWith(`/tasks/${RENT}`) && !init?.method && api.updated.length > 0) await gate;
      return answer(url, init);
    });

    type('pay rent #bills');
    act(() => title().blur());
    await waitFor(() => expect(api.requests.at(-1)).toMatch(/^GET \/views/));
    type('pay rent #garden');
    act(() => title().blur());
    release();
    await settled();

    expect(api.updated.at(-1)).toEqual({ id: RENT, title: 'pay rent', labelIds: ['label-house', 'label-bills', 'label-garden'] });
  });

  it('files the task under a typed collection', async () => {
    const { api, leave } = await openPanel();
    type('pay rent @work');
    await leave();

    expect(api.requests).toContain(`PATCH /tasks/${RENT}/move`);
    expect(within(panel()).getByText('Work')).toBeInTheDocument();
    expect(title()).toHaveTextContent(/^pay rent$/);
    expect(listRow('pay rent')).toBeNull();
  });

  it('sends one rename when only words changed, and nothing when none did', async () => {
    const { api, leave } = await openPanel();
    for (const text of ['pay rent', '']) {
      type(text);
      await leave();
      expect(title()).toHaveTextContent(/^pay rent$/);
    }
    expect(api.updated).toEqual([]);

    type('pay the rent');
    fireEvent.keyDown(title(), { key: 'Enter' });
    expect(title()).not.toHaveFocus();
    await leave();
    expect(api.updated).toEqual([{ id: RENT, title: 'pay the rent' }]);
    expect(title()).toHaveTextContent('pay the rent');
  });

  it('puts the old title back and shows what was typed when saving fails, until it is saved', async () => {
    const { api, leave } = await openPanel();
    api.failNextUpdate();
    type('pay the rent tomorrow');
    await leave();
    expect(title()).toHaveTextContent(/^pay rent$/);
    expect(within(panel()).getByRole('alert')).toHaveTextContent('Could not save "pay the rent tomorrow". Try again.');

    type('pay the rent tomorrow');
    await leave();
    expect(title()).toHaveTextContent(/^pay the rent$/);
    expect(within(panel()).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a rename from elsewhere, but not over a title being typed', async () => {
    const { client, leave, settled } = await openPanel();
    const renameElsewhere = (name: string) => {
      client.setQueryData<TaskDetailDto>(taskDetailQueryKey(RENT), (detail) => detail && { ...detail, task: { ...detail.task, title: name } });
      return settled();
    };
    await renameElsewhere('pay the bills');
    expect(title()).toHaveTextContent('pay the bills');

    type('pay the bills today');
    await renameElsewhere('pay nothing');
    expect(title()).toHaveTextContent('pay the bills today');
    fireEvent.keyDown(title(), { key: 'Escape' });
    await leave();
    expect(title()).toHaveTextContent('pay nothing');
  });
});
