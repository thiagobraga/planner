import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DailyRoute } from '../DailyRoutes';
import { runPageShortcut } from '../../stores/pageShortcutsStore';
import { dailyView } from '../../test/dailyFixtures';
import { queriesSettled } from '../../test/render';
import { typeText } from '../../test/editableText';
import { formatDueDate } from '../../utils/formatDueDate';
import { I18nProvider } from '../../i18n/I18nContext';
import { PlannerDragProvider } from '../../contexts/PlannerDragContext';
import { fetchDaily, fetchPreferences, fetchCollections, fetchInboxTasks, apiUpdatePreferences } from '../../api/client';
import { apiCreateTask } from '../../api/tasks';
import type { ApiTask, Preferences } from '../../types/api';

const mockFetchDaily = vi.mocked(fetchDaily);
const mockFetchPreferences = vi.mocked(fetchPreferences);
const mockFetchCollections = vi.mocked(fetchCollections);
const mockApiUpdatePreferences = vi.mocked(apiUpdatePreferences);

vi.mock('../../api/tasks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/tasks')>()),
  apiCreateTask: vi.fn(),
}));

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  fetchDaily: vi.fn(),
  fetchPreferences: vi.fn(),
  fetchCollections: vi.fn(),
  apiToggleTask: vi.fn(),
  apiUpdatePreferences: vi.fn(),
  fetchInboxTasks: vi.fn(),
}));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ logout: vi.fn() }),
}));

vi.mock('../../hooks/useSync', () => ({
  useSync: vi.fn(),
}));

vi.mock('../../hooks/useMidnightTimer', () => ({
  useMidnightTimer: vi.fn(),
}));

vi.mock('../../components/TaskList', () => ({
  TaskList: ({ tasks }: { tasks: { id: string; title: string }[] }) => (
    <div data-testid="task-list">
      {tasks.map((t) => (
        <div key={t.id}>{t.title}</div>
      ))}
    </div>
  ),
}));

vi.mock('../../utils/phrases', () => ({
  getPhrase: () => 'Make today count',
}));

function dateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const today = new Date();
const yesterday = new Date(today);
yesterday.setDate(yesterday.getDate() - 1);
const inSevenDays = new Date(today);
inSevenDays.setDate(inSevenDays.getDate() + 7);

const todayKey = dateKey(today);
const yesterdayKey = dateKey(yesterday);
const inSevenDaysKey = dateKey(inSevenDays);

const basePreferences: Preferences = {
  userId: 'user-1',
  locale: 'en',
  timeZone: 'UTC',
  weekStart: 'sunday',
  theme: 'light',
  notificationsEnabled: true,
  font: 'lora',
  showDots: true,
  background: 'beige',
  smallCaps: false,
  hideCompletedTasks: false,
  showNotes: true,
};

const overdueTask: ApiTask = {
  id: 'task-overdue', title: 'Overdue task', priority: 4, collectionId: 'col-1',
  isCompleted: false, orderValue: 0, depth: 0, type: 'task', dueDate: yesterdayKey,
};
const todayTask: ApiTask = {
  id: 'task-today', title: 'Today task', priority: 4, collectionId: 'col-1',
  isCompleted: false, orderValue: 0, depth: 0, type: 'task', dueDate: todayKey,
};
const noDateTask: ApiTask = {
  id: 'task-no-date', title: 'No date task', priority: 4, collectionId: 'col-1',
  isCompleted: false, orderValue: 0, depth: 0, type: 'task',
};

async function renderPage(slug = 'list') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const view = render(
    <QueryClientProvider client={client}>
      <I18nProvider>
        <MemoryRouter initialEntries={[`/daily/${slug}`]}>
          <PlannerDragProvider>
            <Routes><Route path="/daily/:view" element={<DailyRoute />} /></Routes>
          </PlannerDragProvider>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );
  await queriesSettled(client);
  return view;
}

async function switchToColumnCards() {
  fireEvent.click(screen.getByRole('button', { name: 'View' }));
  fireEvent.click(screen.getByRole('menuitemradio', { name: /Columns/ }));
  fireEvent.click(await screen.findByRole('radio', { name: 'Cards' }));
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  mockFetchPreferences.mockResolvedValue(basePreferences);
  mockFetchCollections.mockResolvedValue([]);
  mockApiUpdatePreferences.mockImplementation(async (patch) => ({ ...basePreferences, ...patch }));
  vi.mocked(fetchInboxTasks).mockResolvedValue({ tasks: [overdueTask, todayTask, noDateTask], collectionId: null, sections: [], statuses: [], completionStatusId: null, boardOrder: { status: {}, priority: {} } });
  mockFetchDaily.mockResolvedValue(dailyView({
    overdue: [overdueTask],
    today: [todayTask],
  }));
});

describe('DailyPage week kanban view', () => {
  it('opens an inline card and creates a task with the selected day', async () => {
    vi.mocked(apiCreateTask).mockResolvedValue({ ...todayTask, id: 'created', title: 'Plan the day' });
    const { container } = await renderPage();
    await screen.findByText('Today task');
    await switchToColumnCards();
    await screen.findByTestId('daily-week-board');
    const column = within(container.querySelector(`[data-column-id="day:${todayKey}"]`)! as HTMLElement);
    fireEvent.click(column.getByRole('button', { name: 'New task…' }));
    const input = column.getByRole('textbox', { name: 'Task title' });
    expect(input).toHaveFocus();
    typeText(input, 'Plan the day');
    fireEvent.submit(input.closest('form')!);
    await waitFor(() => expect(apiCreateTask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Plan the day', dueDate: todayKey })));
    expect(await column.findByRole('heading', { name: 'Plan the day' })).toBeInTheDocument();
    expect(screen.queryByText('Drop work here')).not.toBeInTheDocument();
  });

  it('cancels a draft without creating an empty task and keeps failed drafts for retry', async () => {
    vi.mocked(apiCreateTask).mockRejectedValue(new Error('Unavailable'));
    const { container } = await renderPage();
    await screen.findByText('Today task');
    await switchToColumnCards();
    await screen.findByTestId('daily-week-board');
    const column = within(container.querySelector('[data-column-id="migrate"]')! as HTMLElement);
    fireEvent.click(column.getByRole('button', { name: 'New task…' }));
    fireEvent.keyDown(column.getByRole('textbox'), { key: 'Escape' });
    expect(column.queryByRole('textbox')).not.toBeInTheDocument();
    expect(apiCreateTask).not.toHaveBeenCalled();
    fireEvent.click(column.getByRole('button', { name: 'New task…' }));
    const input = column.getByRole('textbox');
    typeText(input, 'Undated task');
    fireEvent.submit(input.closest('form')!);
    expect(await column.findByRole('alert')).toHaveTextContent('Could not add task');
    expect(input).toHaveTextContent('Undated task');
    expect(apiCreateTask).toHaveBeenCalledWith(expect.objectContaining({ dueDate: undefined }));
  });

  it('switches to the day columns from the View menu, hiding the chronological list', async () => {
    await renderPage();
    await screen.findByText('Today task');

    await switchToColumnCards();

    expect(await screen.findByTestId('daily-week-board')).toBeInTheDocument();
    expect(screen.queryByTestId('task-list')).not.toBeInTheDocument();
  });

  it('keeps Migrate scoped to Daily tasks while still showing scheduled tasks in their day column', async () => {
    const { container } = await renderPage();
    await screen.findByText('Today task');

    await switchToColumnCards();
    await screen.findByTestId('daily-week-board');

    const migrateColumn = container.querySelector('[data-column-id="migrate"]');
    const todayColumn = container.querySelector(`[data-column-id="day:${todayKey}"]`);

    expect(migrateColumn).toHaveTextContent('Overdue task');
    expect(migrateColumn).not.toHaveTextContent('No date task');
    expect(todayColumn).toHaveTextContent('Today task');
  });

  it.each(['cards', 'kanban'])('excludes completed tasks from Migrate in %s', async (view) => {
    const completedOverdue = { ...overdueTask, id: 'completed-overdue', title: 'Completed overdue', isCompleted: true };
    const completedToday = { ...todayTask, id: 'completed-today', title: 'Completed today', isCompleted: true };
    mockFetchDaily.mockResolvedValue(dailyView({
      overdue: [overdueTask, completedOverdue],
      today: [todayTask, completedToday],
    }));

    const { container } = await renderPage(view);
    await screen.findByTestId('daily-week-board');
    await screen.findByText('Overdue task');

    const migrateColumn = container.querySelector('[data-column-id="migrate"]');
    const todayColumn = container.querySelector(`[data-column-id="day:${todayKey}"]`);
    expect(migrateColumn).toHaveTextContent('Overdue task');
    expect(migrateColumn).not.toHaveTextContent('Completed overdue');
    expect(todayColumn).toHaveTextContent('Completed today');
  });

  it('hides the due date on day column cards but keeps it in Migrate', async () => {
    const { container } = await renderPage();
    await screen.findByText('Today task');

    await switchToColumnCards();
    await screen.findByTestId('daily-week-board');

    expect(container.querySelector(`[data-column-id="day:${todayKey}"] .board-card-date`)).toBeNull();
    expect(container.querySelector('[data-column-id="migrate"] .board-card-date')).toHaveTextContent(
      formatDueDate(yesterdayKey, 'en', 'numeric'),
    );
  });

  it('shows the week board on /daily/cards', async () => {
    await renderPage('cards');

    expect(await screen.findByTestId('daily-week-board')).toBeInTheDocument();
  });

  it('uses the selected date display in week column titles', async () => {
    mockFetchPreferences.mockResolvedValue({ ...basePreferences, dateFormat: 'YYYY-MM-DD' });
    await renderPage('cards');

    const heading = await screen.findByRole('heading', { name: `${todayKey} · Today`, exact: true });
    expect(heading).toHaveClass('daily-board-column-title');
  });

  it('opens page options when the empty Daily area is right-clicked', async () => {
    const { container } = await renderPage();
    await screen.findByText('Today task');

    fireEvent.contextMenu(container.querySelector('.daily-page')!, { clientX: 100, clientY: 100 });

    expect(await screen.findByRole('menu')).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'List' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('menuitemradio', { name: 'Columns' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Notebook' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Cards' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /Next days/ })).not.toBeInTheDocument();
  });

  it('moves the visible week forward when the next arrow is clicked', async () => {
    const { container } = await renderPage();
    await screen.findByText('Today task');

    await switchToColumnCards();
    await screen.findByTestId('daily-week-board');

    expect(container.querySelector(`[data-column-id="day:${todayKey}"]`)).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(container.querySelector(`[data-column-id="day:${todayKey}"]`)).toBeNull();
    expect(container.querySelector(`[data-column-id="day:${inSevenDaysKey}"]`)).not.toBeNull();
  });

  it('answers the view shortcuts: range by number, style by v s, layout by v l', async () => {
    const { container } = await renderPage('columns');
    await screen.findByTestId('daily-week-board');

    act(() => runPageShortcut('view:range:3'));
    await waitFor(() => expect(mockApiUpdatePreferences).toHaveBeenCalledWith({ dailyView: { style: 'notebook', range: 'd3' } }));
    act(() => runPageShortcut('view:style'));
    await waitFor(() => expect(mockApiUpdatePreferences).toHaveBeenLastCalledWith({ dailyView: { style: 'cards', range: 'd3' } }));
    act(() => runPageShortcut('view:layout:list'));
    await waitFor(() => expect(container.querySelector('[data-testid="daily-week-board"]')).toBeNull());
  });
});
