import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { TaskDetailHost } from '../../components/detail/TaskDetailHost';
// Lazy in the app. Loaded here so the first test does not spend its timeout importing them.
import '../../components/detail/TaskDetailPanel';
import '../../components/detail/DocumentEditor';
import { Notice } from '../../components/Notice';
import { clearDocumentDrafts } from '../../hooks/useDocumentDraft';
import { useNoticeStore } from '../../stores/noticeStore';
import { TaskPage } from '../TaskPage';
import type { TaskDetailDto, TaskDetailItem } from '../../contracts/taskDetail';

vi.mock('../../utils/socket', () => ({ getSocketId: () => 'socket-1', getSocket: () => ({ on: vi.fn(), off: vi.fn() }) }));
vi.mock('../../utils/authEvents', () => ({ notifyUnauthorized: () => {} }));

const ROOT = '11111111-1111-4111-8111-111111111111';
const CHILD = '22222222-2222-4222-8222-222222222222';
const MISSING = '44444444-4444-4444-8444-444444444444';

const item = (id: string, title: string, parentTaskId: string | null): TaskDetailItem => ({
  id, title, parentTaskId, collectionId: 'work', sectionId: null, type: 'task', isCompleted: false, statusId: null,
  priority: 4, dueDate: null, deadlineDate: null, orderValue: 0, depth: 0,
});
const detail = (id: string, title: string, extra: Partial<TaskDetailDto>): TaskDetailDto => ({
  task: { ...item(id, title, null), dueTime: null, endTime: null, durationMinutes: null, deadlineTime: null, recurrenceRule: null, labels: [], fields: [] },
  collection: { id: 'work', name: 'Work', color: '#7a9e7e' }, section: null, status: null, ancestors: [], descendants: [], claim: null, ...extra,
});
const details: Record<string, TaskDetailDto> = {
  [ROOT]: detail(ROOT, 'Plan the slice', { section: { id: 's1', name: 'Backlog' }, descendants: [item(CHILD, 'Write tests', ROOT)] }),
  [CHILD]: detail(CHILD, 'Write tests', { ancestors: [{ id: ROOT, title: 'Plan the slice' }] }),
};
const collection = (id: string, name: string, parentId: string | null) => ({ id, name, parentId, color: '#7a9e7e', isInbox: false, isArchived: false, orderValue: 0 });

const respond = (status: number, body: unknown) => Promise.resolve({ ok: status < 400, status, json: async () => body });
const writeText = vi.fn();

beforeEach(() => {
  clearDocumentDrafts();
  useNoticeStore.setState({ notice: null });
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    const path = String(url).replace(/^.*\/api\/v1/, '');
    const id = path.split('/')[2];
    if (path === '/collections') return respond(200, [collection('dev', 'Dev', null), collection('work', 'Work', 'dev')]);
    if (path.endsWith('/document')) return respond(200, { taskId: id, content: { type: 'doc', content: [{ type: 'paragraph' }] }, schemaVersion: 1, revision: 0, updatedAt: null, updatedBy: null });
    if (path.endsWith('/comments')) return respond(200, []);
    if (path.startsWith('/tasks/')) return details[id] ? respond(200, details[id]) : respond(404, { error: { code: 'NOT_FOUND', message: 'Not found' } });
    return respond(200, []);
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Location() {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{pathname + search}</output>;
}

function renderAt(path: string) {
  return renderWithProviders(
    <>
      <Routes>
        <Route path="/task/:id" element={<TaskPage />} />
        <Route path="*" element={<p>List page</p>} />
      </Routes>
      <TaskDetailHost />
      <Notice />
      <Location />
    </>,
    undefined,
    [path],
  );
}

const location = () => screen.getByTestId('location').textContent;
const title = (name: string) => screen.findByRole('heading', { level: 1, name }, { timeout: 5000 });

describe('TaskPage', () => {
  it('shows the item with its collection path, section, properties, description, subtasks and activity', async () => {
    renderAt(`/task/${ROOT}`);
    await title('Plan the slice');

    const trail = screen.getByRole('navigation', { name: 'Where this item is' });
    expect(await within(trail).findByRole('link', { name: 'Dev' })).toHaveAttribute('href', '/collection/dev');
    expect(within(trail).getByRole('link', { name: 'Work' })).toHaveAttribute('href', '/collection/work');
    expect(within(trail).getByText('Backlog')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Properties' })).toBeInTheDocument();
    expect(await screen.findByRole('textbox', { name: 'Description' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Subtasks' })).getByRole('button', { name: 'Open Write tests' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Activity' })).toBeInTheDocument();
  });

  it('opens a subtask on its own page, with a link back to its parent', async () => {
    renderAt(`/task/${ROOT}`);
    await title('Plan the slice');
    fireEvent.click(screen.getByRole('button', { name: 'Open Write tests' }));

    await title('Write tests');
    expect(location()).toBe(`/task/${CHILD}`);
    fireEvent.click(screen.getByRole('link', { name: 'Plan the slice' }));
    await title('Plan the slice');
    expect(location()).toBe(`/task/${ROOT}`);
  });

  it('keeps the panel closed over the page, even when the address asks for it', async () => {
    renderAt(`/task/${ROOT}?task=${CHILD}`);
    await title('Plan the slice');
    expect(screen.queryByRole('complementary', { name: 'Task details' })).not.toBeInTheDocument();
  });

  it.each([['an item without access', MISSING], ['a broken link', 'not-an-id']])('explains %s', async (_case, id) => {
    renderAt(`/task/${id}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('This item does not exist or you do not have access to it.');
  });
});

describe('expanding the panel', () => {
  it('replaces the panel with the page of the same item', async () => {
    renderAt(`/inbox?task=${ROOT}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Open full page' }, { timeout: 5000 }));

    await title('Plan the slice');
    expect(location()).toBe(`/task/${ROOT}`);
    expect(screen.queryByRole('complementary', { name: 'Task details' })).not.toBeInTheDocument();
  });
});

describe('sharing', () => {
  it.each([['page', `/task/${ROOT}`], ['panel', `/inbox?task=${ROOT}`]])('copies the link to the page in one click from the %s', async (_surface, path) => {
    renderAt(path);
    fireEvent.click(await screen.findByRole('button', { name: 'Copy link' }, { timeout: 5000 }));
    expect(await screen.findByText('Link copied')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledExactlyOnceWith(`${window.location.origin}/task/${ROOT}`);
  });

  it('offers the link and the ID from the arrow, then returns focus to it', async () => {
    renderAt(`/task/${ROOT}`);
    const arrow = await screen.findByRole('button', { name: 'More ways to share' }, { timeout: 5000 });
    fireEvent.click(arrow);
    const menu = screen.getByRole('menu', { name: 'More ways to share' });
    expect(within(menu).getByRole('menuitem', { name: 'Copy link' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowDown' });
    expect(within(menu).getByRole('menuitem', { name: 'Copy ID' })).toHaveFocus();
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Copy ID' }));

    expect(await screen.findByText('ID copied')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledExactlyOnceWith(ROOT);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(arrow).toHaveFocus();
  });

  it('says so when the browser refuses the clipboard', async () => {
    writeText.mockRejectedValue(new DOMException('denied', 'NotAllowedError'));
    renderAt(`/task/${ROOT}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Copy link' }, { timeout: 5000 }));
    expect(await screen.findByText('Could not copy')).toBeInTheDocument();
    expect(screen.queryByText('Link copied')).not.toBeInTheDocument();
  });
});
