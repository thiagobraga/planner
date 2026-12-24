import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { typeText } from '../../../test/editableText';
import { renderWithProviders } from '../../../test/render';
import { fieldValue } from '../../../test/customFields';
import { TaskDetailHost } from '../TaskDetailHost';
// Lazy in the app. Loaded here so the first test does not spend its timeout importing them.
import '../TaskDetailPanel';
import '../DocumentEditor';
import { clearDocumentDrafts } from '../../../hooks/useDocumentDraft';
import { openTaskDetails, useTaskDetailStore } from '../../../stores/taskDetailStore';
import type { TaskDetailDto, TaskDetailItem, TaskDetailTask } from '../../../contracts/taskDetail';

vi.mock('../../../utils/socket', () => ({ getSocketId: () => 'socket-1', getSocket: () => ({ on: vi.fn(), off: vi.fn() }) }));
vi.mock('../../../utils/authEvents', () => ({ notifyUnauthorized: () => {} }));
vi.mock('../../../utils/offlineQueue', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../utils/offlineQueue')>()), isOnline: () => true }));

const ROOT = '11111111-1111-4111-8111-111111111111';
const CHILD = '22222222-2222-4222-8222-222222222222';
const EMPTY = '33333333-3333-4333-8333-333333333333';
const MISSING = '44444444-4444-4444-8444-444444444444';
const UNSUPPORTED = '55555555-5555-4555-8555-555555555555';
const EMBED = '66666666-6666-4666-8666-666666666666';
const LINKED = '77777777-7777-4777-8777-777777777777';
const LOOSE = '88888888-8888-4888-8888-888888888888';
const CLAIMED = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const item = (id: string, title: string, parentTaskId: string | null, extra: Partial<TaskDetailItem> = {}): TaskDetailItem => ({
  id, title, parentTaskId, collectionId: 'col', sectionId: null, type: 'task', isCompleted: false, statusId: null,
  priority: 4, dueDate: null, deadlineDate: null, orderValue: 0, depth: 0, ...extra,
});

const openTask = (id: string, title: string, parentTaskId: string | null, extra: Partial<TaskDetailTask> = {}): TaskDetailTask => ({
  ...item(id, title, parentTaskId), dueTime: null, endTime: null, durationMinutes: null, deadlineTime: null, recurrenceRule: null, labels: [], fields: [], ...extra,
});

const COLLECTION = { id: 'col', name: 'Work', color: '#7a9e7e' };
const WORK = { ...COLLECTION, isInbox: false, isArchived: false };
const HOME = { ...WORK, id: 'home', name: 'Home' };
const STATUS = { id: 'st1', name: 'In progress', color: '#7ea2d6' };

const details: Record<string, TaskDetailDto> = {
  [ROOT]: {
    task: openTask(ROOT, 'Plan the slice', null, {
      statusId: STATUS.id, sectionId: 'sec1', priority: 1,
      dueDate: '2026-12-22', dueTime: '09:30', endTime: '10:15', durationMinutes: 45,
      deadlineDate: '2026-12-24', deadlineTime: '17:00',
      recurrenceRule: { type: 'weekly', interval: 1, weekdays: [2] },
      labels: [{ id: 'l1', name: 'urgent', color: '#d9534f' }],
      fields: [fieldValue({ href: 'https://github.com/o/r/pull/649' })],
    }),
    collection: COLLECTION, section: { id: 'sec1', name: 'Backlog' }, status: STATUS,
    ancestors: [], claim: null,
    descendants: [
      item(CHILD, 'Write tests', ROOT, { orderValue: 1 }),
      item('c2', 'Ship it', ROOT, { orderValue: 2, isCompleted: true }),
      item('c3', 'Unit level', CHILD, { orderValue: 1 }),
      item('n1', 'Context note', ROOT, { orderValue: 3, type: 'note' }),
    ],
  },
  [CHILD]: { task: openTask(CHILD, 'Write tests', ROOT), collection: COLLECTION, section: null, status: null, ancestors: [{ id: ROOT, title: 'Plan the slice' }], claim: null, descendants: [item('c3', 'Unit level', CHILD)] },
  [CLAIMED]: {
    task: openTask(CLAIMED, 'Agent work', null, { durationMinutes: 90 }), collection: COLLECTION, section: null, status: null, ancestors: [], descendants: [],
    claim: { label: 'Agent Alpha', actorType: 'token', claimedAt: '2026-11-20T12:00:00Z', expiresAt: '2099-01-01T12:30:00Z' },
  },
  [EMPTY]: { task: openTask(EMPTY, 'Lonely task', null), collection: COLLECTION, section: null, status: null, ancestors: [], claim: null, descendants: [] },
  [UNSUPPORTED]: { task: openTask(UNSUPPORTED, 'Future doc', null), collection: COLLECTION, section: null, status: null, ancestors: [], claim: null, descendants: [] },
  [EMBED]: {
    task: openTask(EMBED, 'Embedded plan', null), collection: COLLECTION, section: null, status: null,
    ancestors: [], claim: null,
    descendants: [item(LINKED, 'Linked in prose', EMBED, { orderValue: 1 }), item(LOOSE, 'Loose subtask', EMBED, { orderValue: 2 })],
  },
};

let patchCalls: Array<{ url: string; body: unknown }> = [];
let postCalls: Array<{ url: string; body: unknown }> = [];
let failNextCreate = false;

function respond(status: number, body: unknown) {
  return Promise.resolve({ ok: status < 400, status, json: async () => body });
}

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone && query.includes('max-width: 640px'), media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

beforeEach(() => {
  setPhone(false);
  patchCalls = [];
  postCalls = [];
  failNextCreate = false;
  details[EMBED].descendants = details[EMBED].descendants.slice(0, 2);
  clearDocumentDrafts();
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    const path = String(url).replace(/^.*\/api\/v1/, '');
    const id = path.split('/')[2];
    if (init?.method === 'PATCH') {
      patchCalls.push({ url: path, body: init.body ? JSON.parse(String(init.body)) : null });
      return respond(200, {});
    }
    if (init?.method === 'POST') {
      const body = init.body ? JSON.parse(String(init.body)) : null;
      postCalls.push({ url: path, body });
      if (path === '/tasks') {
        if (failNextCreate) return respond(500, {});
        const { title, parentTaskId = null, collectionId, priority = 4, dueDate = null } = body;
        const created = item('99999999-9999-4999-8999-999999999999', title, parentTaskId, { collectionId, priority, dueDate, orderValue: 3 });
        if (parentTaskId) details[EMBED].descendants = [...details[EMBED].descendants, created];
        return respond(201, { ...created, userId: 'u1' });
      }
      return respond(200, {});
    }
    if (path.endsWith('/document')) {
      if (id === EMBED) {
        return respond(200, {
          taskId: id,
          content: {
            type: 'doc',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: 'Plan intro' }] },
              { type: 'taskReference', attrs: { taskId: LINKED, blockId: 'b1' } },
            ],
          },
          schemaVersion: 1, revision: 1, updatedAt: null, updatedBy: null,
        });
      }
      if (id === UNSUPPORTED) {
        return respond(200, {
          taskId: id,
          content: {
            type: 'doc',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: 'Visible fallback text' }] },
              { type: 'callout', content: [{ type: 'text', text: 'Future block' }] },
            ],
          },
          schemaVersion: 1,
          revision: 1,
          updatedAt: null,
          updatedBy: null,
        });
      }
      return respond(200, { taskId: id, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Initial notes' }] }] }, schemaVersion: 1, revision: 0, updatedAt: null, updatedBy: null });
    }
    if (path.endsWith('/comments')) {
      if (id !== CLAIMED) return respond(200, []);
      return respond(200, [
        { id: 'k1', taskId: id, userId: 'u1', body: 'PR opened: https://github.com/o/r/pull/1', createdAt: '2026-11-20T12:05:00Z', updatedAt: null, actorLabel: 'Agent Alpha' },
        { id: 'k2', taskId: id, userId: 'u1', body: 'Thanks', createdAt: '2026-11-20T12:06:00Z', updatedAt: null, actorLabel: null },
      ]);
    }
    if (path === '/collections') return respond(200, [WORK, HOME]);
    if (path === '/labels') return respond(200, []);
    if (path.startsWith('/tasks/') && details[id]) return respond(200, details[id]);
    return respond(404, { error: { code: 'NOT_FOUND', message: 'Task not found' } });
  }));
});

afterEach(() => {
  // Unmounting saves a pending edit, so it must happen while fetch is still stubbed.
  cleanup();
  vi.unstubAllGlobals();
  clearDocumentDrafts();
  useTaskDetailStore.setState({ taskId: null, navigator: null, origin: null, focusRequest: 0, leaveGuard: null });
});

const propertyValue = (properties: HTMLElement, term: string) =>
  within(properties).getByText(term, { selector: 'dt' }).nextElementSibling as HTMLElement;

async function loadedPanel(role: 'complementary' | 'dialog' = 'complementary') {
  await screen.findByRole('textbox', { name: 'Title' }, { timeout: 5000 });
  return screen.getByRole(role, { name: 'Task details' });
}

function renderAt(taskId?: string) {
  return renderWithProviders(
    <>
      <button type="button" data-task-id="row">Origin row</button>
      <TaskDetailHost />
    </>,
    undefined,
    [taskId ? `/inbox?task=${taskId}` : '/inbox'],
  );
}

describe('TaskDetailPanel', () => {
  it('opens from a row, shows progress over task leaves and returns focus to the row on close', async () => {
    renderAt();
    const row = screen.getByRole('button', { name: 'Origin row' });
    row.focus();
    act(() => openTaskDetails(ROOT, { origin: row }));

    const panel = await loadedPanel();
    expect(within(panel).getByRole('textbox', { name: 'Title' })).toHaveTextContent('Plan the slice');
    const properties = within(panel).getByRole('region', { name: 'Properties' });
    const bar = within(properties).getByRole('progressbar', { name: 'Progress' });
    expect(bar).toHaveAttribute('aria-valuenow', '1');
    expect(bar).toHaveAttribute('aria-valuemax', '2');
    expect(within(properties).getByText('1 of 2')).toBeInTheDocument();
    expect(within(panel).getByRole('heading', { name: 'Other subtasks' })).toBeInTheDocument();
    await screen.findByRole('textbox', { name: 'Description' });

    fireEvent.click(within(panel).getByRole('button', { name: 'Close details' }));
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Task details' })).not.toBeInTheDocument());
    await waitFor(() => expect(row).toHaveFocus());
  });

  it('cancels an inline title edit on Escape without calling rename', async () => {
    renderAt(ROOT);
    const panel = await loadedPanel();
    const titleInput = within(panel).getByRole('textbox', { name: 'Title' });

    act(() => titleInput.focus());
    typeText(titleInput, 'Accidental edit');
    expect(within(panel).getByRole('textbox', { name: 'Title' })).toHaveTextContent('Accidental edit');
    fireEvent.keyDown(titleInput, { key: 'Escape' });

    expect(within(panel).getByRole('textbox', { name: 'Title' })).toHaveTextContent('Plan the slice');
    expect(patchCalls).toHaveLength(0);
  });

  it('shows the whole descendant tree in Only tasks and preserves description across mode switches', async () => {
    renderAt(ROOT);
    const panel = await loadedPanel();
    expect(await screen.findByRole('textbox', { name: 'Description' })).toHaveTextContent('Initial notes');

    fireEvent.click(within(panel).getByRole('radio', { name: 'Only tasks' }));

    expect(within(panel).getByRole('radio', { name: 'Only tasks' })).toHaveAttribute('aria-checked', 'true');
    expect(within(panel).getByText('1 of 2 done')).toBeInTheDocument();
    expect(within(panel).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    const rows = within(panel).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Write tests0 of 1',
      'Unit levelnot in description',
      'Ship itnot in description',
      '-Context notenot in description',
    ]);
    expect(rows[1]).toHaveStyle({ paddingInlineStart: '24px' });
    expect(within(rows[2]).getByRole('checkbox')).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByRole('textbox', { name: 'Description' })).not.toBeInTheDocument();

    fireEvent.click(within(panel).getByRole('radio', { name: 'Full content' }));
    expect(await screen.findByRole('textbox', { name: 'Description' })).toHaveTextContent('Initial notes');
  });

  it('renders readable fallback text instead of a blank editor when a document contains unsupported blocks', async () => {
    renderAt(UNSUPPORTED);
    const panel = await loadedPanel();
    expect(await within(panel).findByText(/read only/i)).toBeInTheDocument();
    expect(within(panel).getByText(/Visible fallback text/)).toBeInTheDocument();
  });

  it('renders an embedded task as a live row in the text and keeps only unlinked subtasks under Other subtasks', async () => {
    renderAt(EMBED);
    const panel = await loadedPanel();
    const editor = await screen.findByRole('textbox', { name: 'Description' });
    expect(await within(editor).findByRole('button', { name: 'Open Linked in prose' })).toBeInTheDocument();
    const others = within(panel).getByRole('region', { name: 'Other subtasks' });
    expect(within(others).getByText('Loose subtask')).toBeInTheDocument();
    expect(within(others).queryByText('Linked in prose')).not.toBeInTheDocument();

    fireEvent.click(within(editor).getByRole('checkbox', { name: 'Complete: Linked in prose' }));
    await waitFor(() => expect(postCalls.some((call) => call.url === `/tasks/${LINKED}/complete`)).toBe(true));
  });

  it('nests an embedded task\'s own subtasks under its row and keeps them out of Other subtasks', async () => {
    details[EMBED].descendants = [...details[EMBED].descendants, item('g1', 'Nested step', LINKED, { orderValue: 1 })];
    renderAt(EMBED);
    const panel = await loadedPanel();
    const editor = await screen.findByRole('textbox', { name: 'Description' });
    const nested = await within(editor).findByRole('button', { name: 'Open Nested step' });
    expect(nested.closest('.detail-row')).toHaveStyle({ paddingInlineStart: '24px' });
    expect(within(editor).getByText('0 of 1')).toBeInTheDocument();
    const others = within(panel).getByRole('region', { name: 'Other subtasks' });
    expect(within(others).queryByText('Nested step')).not.toBeInTheDocument();
    expect(within(others).getByText('Loose subtask')).toBeInTheDocument();
  });

  it('creates a real child task from the editor and inserts its block at the caret', async () => {
    renderAt(EMBED);
    const panel = await loadedPanel();
    await screen.findByRole('textbox', { name: 'Description' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Add task to text' }));
    const input = await within(panel).findByRole('textbox', { name: 'New task title' });
    typeText(input, 'Brand new step');
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => expect(postCalls.find((call) => call.url === '/tasks')?.body).toMatchObject({ title: 'Brand new step', parentTaskId: EMBED, collectionId: 'col' }));
    const editor = screen.getByRole('textbox', { name: 'Description' });
    expect(await within(editor).findByRole('button', { name: 'Open Brand new step' })).toBeInTheDocument();
  });

  describe('typing a new subtask', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 14, 5) });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const openComposer = async () => {
      renderAt(EMBED);
      const panel = await loadedPanel();
      const editor = await screen.findByRole('textbox', { name: 'Description' });
      fireEvent.click(within(panel).getByRole('button', { name: 'Add task to text' }));
      const input = await within(panel).findByRole('textbox', { name: 'New task title' });
      await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).endsWith('/collections'))).toBe(true));
      return { panel, editor, input };
    };
    const created = () => postCalls.find((call) => call.url === '/tasks')?.body;

    it('saves every typed field under the open task', async () => {
      const { panel, editor, input } = await openComposer();
      typeText(input, 'pay rent tomorrow @work !!');
      await waitFor(() => expect(within(panel).getByRole('group', { name: 'Recognized in the text' })).toHaveTextContent('Work'));
      fireEvent.keyDown(input, { key: 'Enter' });

      expect(await within(editor).findByRole('button', { name: 'Open pay rent' })).toBeInTheDocument();
      expect(created()).toEqual({ title: 'pay rent', parentTaskId: EMBED, collectionId: WORK.id, dueDate: '2026-12-23', priority: 2 });
    });

    it('leaves the text alone when a typed collection takes the task away', async () => {
      const { panel, editor, input } = await openComposer();
      typeText(input, 'pay rent tomorrow @home !!');
      await waitFor(() => expect(within(panel).getByRole('group', { name: 'Recognized in the text' })).toHaveTextContent('Home'));
      fireEvent.keyDown(input, { key: 'Enter' });

      await waitFor(() => expect(input).not.toBeInTheDocument());
      expect(created()).toEqual({ title: 'pay rent', collectionId: HOME.id, dueDate: '2026-12-23', priority: 2 });
      expect(within(editor).queryByRole('button', { name: 'Open pay rent' })).not.toBeInTheDocument();
      await waitFor(() => expect(editor).toHaveFocus());
    });

    it('keeps the text and says so when saving fails', async () => {
      const { panel, input } = await openComposer();
      failNextCreate = true;
      typeText(input, 'pay rent tomorrow !!');
      fireEvent.keyDown(input, { key: 'Enter' });

      expect(await within(panel).findByRole('alert')).toBeInTheDocument();
      expect(input).toHaveTextContent('pay rent tomorrow !!');
    });
  });

  it('refreshes the lists behind the panel after creating a subtask, since they skip this tab\'s own sync echo', async () => {
    const invalidate = vi.spyOn(QueryClient.prototype, 'invalidateQueries');
    renderAt(EMBED);
    const panel = await loadedPanel();
    await screen.findByRole('textbox', { name: 'Description' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Add task to text' }));
    const input = await within(panel).findByRole('textbox', { name: 'New task title' });
    typeText(input, 'Listed step');
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => {
      const keys = invalidate.mock.calls.map(([filters]) => JSON.stringify(filters?.queryKey));
      expect(keys).toEqual(expect.arrayContaining(['["collection"]', '["inbox"]', '["daily"]']));
    });
    invalidate.mockRestore();
  });

  it('hands focus back to the editor at once, so keys typed right after Enter are not lost', async () => {
    renderAt(EMBED);
    const panel = await loadedPanel();
    const editor = await screen.findByRole('textbox', { name: 'Description' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Add task to text' }));
    const input = await within(panel).findByRole('textbox', { name: 'New task title' });
    // Tiptap's focus() waits a frame; block frames so only a synchronous hand-off passes.
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    try {
      typeText(input, 'Fast typist');
      fireEvent.keyDown(input, { key: 'Enter' });
      await within(editor).findByRole('button', { name: 'Open Fast typist' });
      expect(editor).toHaveFocus();
    } finally {
      raf.mockRestore();
    }
  });

  it('leaves the caret in a paragraph after an inserted task so the next keystroke cannot replace it', async () => {
    renderAt(EMBED);
    const panel = await loadedPanel();
    const editor = await screen.findByRole('textbox', { name: 'Description' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Add task to text' }));
    const input = await within(panel).findByRole('textbox', { name: 'New task title' });
    typeText(input, 'Caret step');
    fireEvent.keyDown(input, { key: 'Enter' });

    const button = await within(editor).findByRole('button', { name: 'Open Caret step' });
    const block = [...editor.children].find((child) => child.contains(button))!;
    const next = block.nextElementSibling;
    expect(next?.tagName).toBe('P');
    await waitFor(() => expect(next?.contains(window.getSelection()?.anchorNode ?? null)).toBe(true));
  });

  it('opens a subtask with a breadcrumb back to its parent', async () => {
    renderAt(ROOT);
    const panel = await loadedPanel();
    await screen.findByRole('textbox', { name: 'Description' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Open Write tests' }));

    await waitFor(() => expect(within(panel).getByRole('textbox', { name: 'Title' })).toHaveTextContent('Write tests'));
    await screen.findByRole('textbox', { name: 'Description' });
    const crumbs = within(panel).getByRole('navigation', { name: 'Parent tasks' });
    fireEvent.click(within(crumbs).getByRole('button', { name: 'Plan the slice' }));
    await waitFor(() => expect(within(panel).getByRole('textbox', { name: 'Title' })).toHaveTextContent('Plan the slice'));
    await screen.findByRole('textbox', { name: 'Description' });
  });

  it('shows the agent holding a claim, who wrote each comment and links in comments', async () => {
    renderAt(CLAIMED);
    const panel = await loadedPanel();
    expect(await within(panel).findByText('Claimed by Agent Alpha')).toBeInTheDocument();
    const link = await within(panel).findByRole('link', { name: 'https://github.com/o/r/pull/1' });
    expect(link).toHaveAttribute('href', 'https://github.com/o/r/pull/1');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    const items = within(panel).getAllByRole('listitem').filter((li) => li.closest('.detail-comments'));
    expect(within(items[0]).getByText('Agent Alpha')).toBeInTheDocument();
    expect(within(items[1]).queryByText('Agent Alpha')).not.toBeInTheDocument();
  });

  it('says No subtasks rather than a percentage for an empty plan', async () => {
    renderAt(EMPTY);
    const panel = await loadedPanel();
    expect(await within(panel).findByText('No subtasks')).toBeInTheDocument();
    expect(within(panel).queryByText(/%/)).not.toBeInTheDocument();
    await screen.findByRole('textbox', { name: 'Description' });
  });

  it('explains a missing or forbidden item instead of rendering an empty panel', async () => {
    renderAt(MISSING);
    expect(await screen.findByRole('alert')).toHaveTextContent('does not exist or you do not have access');
  });

  it('shows the collection as a chip with its color and section, like the Daily list', async () => {
    renderAt(ROOT);
    const properties = within(await loadedPanel()).getByRole('region', { name: 'Properties' });
    const name = within(properties).getByText('Work');
    const chip = name.closest('.ui-collection-chip') as HTMLElement;
    expect(within(chip).getByText('Backlog')).toBeInTheDocument();
    expect(chip.querySelector('.ui-collection-chip-dot')).toHaveStyle({ backgroundColor: '#7a9e7e' });
  });

  it('shows the collection chip without a section part when the task has none', async () => {
    renderAt(EMPTY);
    const properties = within(await loadedPanel()).getByRole('region', { name: 'Properties' });
    const chip = within(properties).getByText('Work').closest('.ui-collection-chip') as HTMLElement;
    expect(chip.querySelector('.ui-collection-chip-section')).toBeNull();
  });

  it('shows every field at once with the same chips as the task list', async () => {
    renderAt(ROOT);
    const properties = within(await loadedPanel()).getByRole('region', { name: 'Properties' });
    expect(within(properties).queryByRole('button', { name: 'More properties' })).not.toBeInTheDocument();
    expect(propertyValue(properties, 'Type')).toHaveTextContent('Task');
    const date = propertyValue(properties, 'Date');
    expect(date.querySelector('.task-item-due-date svg')).toBeInTheDocument();
    expect(date.querySelector('.task-item-time')).toHaveTextContent('09:30-10:15');
    expect(propertyValue(properties, 'Repeat')).toHaveTextContent('Tue');
    const deadline = propertyValue(properties, 'Deadline');
    expect(deadline).toHaveTextContent('17:00');
    expect(deadline.querySelector('.ui-meta-chip')).toHaveClass('text-danger-text');
    expect(within(propertyValue(properties, 'Priority')).getByText('!1').closest('.ui-meta-chip')).toHaveClass('text-danger-text');
    expect(propertyValue(properties, 'Tags')).toHaveTextContent('#urgent');
    expect(within(propertyValue(properties, 'Fields')).getByRole('link', { name: 'PR 649' })).toHaveAttribute('href', 'https://github.com/o/r/pull/649');
  });

  it('shows the duration alone in Date when the task has no date or time', async () => {
    renderAt(CLAIMED);
    const properties = within(await loadedPanel()).getByRole('region', { name: 'Properties' });
    expect(propertyValue(properties, 'Date').querySelector('.task-item-duration')).toHaveTextContent('1h 30m');
  });

  it('shows its own placeholder for every empty field', async () => {
    renderAt(EMPTY);
    const properties = within(await loadedPanel()).getByRole('region', { name: 'Properties' });
    const placeholders = { Date: 'Someday', Repeat: 'Just once', Deadline: 'No rush', Priority: 'When you can', Tags: 'No tags yet' };
    for (const [term, placeholder] of Object.entries(placeholders)) {
      expect(propertyValue(properties, term)).toHaveTextContent(placeholder);
    }
  });

  it('does not fetch collections or statuses when opening or switching cards', async () => {
    renderAt(ROOT);
    const panel = await loadedPanel();
    await screen.findByRole('textbox', { name: 'Description' });
    expect(within(panel).getByText('Work')).toBeInTheDocument();
    expect(within(panel).getByText('In progress').closest('.ui-meta-chip')).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole('button', { name: 'Open Write tests' }));
    await waitFor(() => expect(within(panel).getByRole('textbox', { name: 'Title' })).toHaveTextContent('Write tests'));
    await screen.findByRole('textbox', { name: 'Description' });

    const requestedUrls = vi.mocked(fetch).mock.calls.map(([url]) => String(url));
    expect(requestedUrls.filter((url) => url.includes('/collections') || url.includes('/statuses'))).toEqual([]);
  });

  it('opens as a docked pane on desktop separated from the page by a rule', async () => {
    setPhone(false);
    renderAt(EMPTY);
    const panel = await loadedPanel();
    expect(panel).toHaveClass('detail-panel--dock');
    expect(panel).not.toHaveClass('detail-panel--sheet');
  });
  it('is a modal sheet on phones that wraps Tab and Shift+Tab between first and last focusable controls', async () => {
    setPhone(true);
    renderAt(EMPTY);
    const sheet = await loadedPanel('dialog');
    expect(sheet).toHaveAttribute('aria-modal', 'true');
    await waitFor(() => expect(sheet).toHaveFocus());
    const commentBox = await within(sheet).findByRole('textbox', { name: 'Add a comment' });
    // Type into comment so the submit button is enabled and becomes the last focusable element
    fireEvent.change(commentBox, { target: { value: 'hello' } });
    const commentBtn = within(sheet).getByRole('button', { name: 'Comment' });
    expect(commentBtn).not.toBeDisabled();

    const close = within(sheet).getByRole('button', { name: 'Close details' });
    close.focus();
    fireEvent.keyDown(sheet, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(commentBtn);

    fireEvent.keyDown(sheet, { key: 'Tab', shiftKey: false });
    expect(document.activeElement).toBe(close);
  });
});
