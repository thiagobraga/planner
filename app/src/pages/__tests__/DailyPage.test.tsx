import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, act, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DailyRoute } from '../DailyRoutes';
import { dailyView } from '../../test/dailyFixtures';
import { queriesSettled } from '../../test/render';
import { typeText } from '../../test/editableText';
import { I18nProvider } from '../../i18n/I18nContext';
import { PlannerDragProvider } from '../../contexts/PlannerDragContext';
import { fetchDaily, fetchPreferences, fetchCollections } from '../../api/client';
import { apiCreateTask } from '../../api/tasks';
import type { ApiTask, Preferences, ApiCollection } from '../../types/api';

const mockFetchDaily = vi.mocked(fetchDaily);
const mockFetchPreferences = vi.mocked(fetchPreferences);
const mockFetchCollections = vi.mocked(fetchCollections);
const mockApiCreateTask = vi.mocked(apiCreateTask);
const basePreferences: Preferences = {
  userId: 'user-1',
  locale: 'en',
  timeZone: 'UTC',
  weekStart: 'monday',
  theme: 'light',
  notificationsEnabled: true,
  font: 'lora',
  showDots: true,
  background: 'beige',
  smallCaps: false,
  hideCompletedTasks: false,
  showNotes: true,
  collapsedCollectionIds: [],
  boardViewModes: {},
};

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
  apiUpdateTask: vi.fn(),
  apiDeleteTask: vi.fn(),
}));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ logout: vi.fn() }),
}));

vi.mock('../../hooks/useTaskDrag', () => ({
  useTaskDrag: () => ({ activeDragId: null }),
}));

vi.mock('../../hooks/useSync', () => ({
  useSync: vi.fn(),
}));

let capturedMidnightCb: (() => void) | null = null;
vi.mock('../../hooks/useMidnightTimer', () => ({
  useMidnightTimer: vi.fn((cb) => {
    capturedMidnightCb = cb;
  }),
}));


const today = new Date();
const yesterday = new Date(today);
yesterday.setDate(yesterday.getDate() - 1);

function dateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dayLabel(d: Date, locale: 'en' | 'pt-BR' = 'en'): string {
  const month = d.toLocaleDateString(locale, { month: 'short' }).replace(/\./g, '').toUpperCase();
  const day = String(d.getDate()).padStart(2, '0');
  const weekday = d.toLocaleDateString(locale, { weekday: 'short' }).replace(/\./g, '').toUpperCase();
  return `${month} ${day} ${weekday}`;
}

const todayKey = dateKey(today);
const yesterdayKey = dateKey(yesterday);

const overdueTask: ApiTask = {
  id: 'task-overdue-1',
  title: 'Overdue task',
  priority: 4,
  collectionId: 'col-1',
  isCompleted: false,
  orderValue: 0,
  depth: 0,
  type: 'task',
  dueDate: yesterdayKey,
};

const todayTask: ApiTask = {
  id: 'task-today-1',
  title: 'Today task',
  priority: 4,
  collectionId: 'col-1',
  isCompleted: false,
  orderValue: 0,
  depth: 0,
  type: 'task',
  dueDate: todayKey,
  createdAt: new Date().toISOString(),
};

const mockCollections: ApiCollection[] = [
  {
    id: 'col-1',
    userId: 'user-1',
    parentId: null,
    name: 'Work',
    color: '#65788a',
    isInbox: false,
    isArchived: false,
    orderValue: 0,
    createdAt: '',
    updatedAt: '',
  },
];

async function renderPage(slug = 'list') {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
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

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  mockFetchDaily.mockResolvedValue(dailyView({ overdue: [overdueTask], today: [todayTask] }));
  mockFetchPreferences.mockResolvedValue(basePreferences);
  mockFetchCollections.mockResolvedValue(mockCollections);
});

describe('DailyPage', () => {
  it('groups tasks from before this week under Migrate', async () => {
    const lastWeek = new Date(today);
    lastWeek.setDate(lastWeek.getDate() - 14);
    mockFetchDaily.mockResolvedValue(dailyView({
      overdue: [{ ...overdueTask, title: 'Last week task', dueDate: dateKey(lastWeek) }],
      today: [todayTask],
    }));
    await renderPage();

    expect(await screen.findByText('Migrate')).toBeInTheDocument();
    expect(screen.queryByText(dayLabel(lastWeek))).not.toBeInTheDocument();
  });

  it('creates the typed task for today when the field loses focus', async () => {
    mockApiCreateTask.mockReturnValue(new Promise(() => {}));
    const { container } = await renderPage();
    await screen.findByText('Today task');

    const todaySection = container.querySelector<HTMLElement>(`[data-day-date="${todayKey}"]`)!;
    const input = within(todaySection).getByRole('textbox', { name: 'New task…' });
    typeText(input, 'Water plants');
    fireEvent.blur(input);

    await waitFor(() =>
      expect(mockApiCreateTask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Water plants', type: 'task', dueDate: todayKey })),
    );
    expect(input).toBeEmptyDOMElement();
  });

  it('shows the labels of a task', async () => {
    mockFetchDaily.mockResolvedValue(dailyView({
      today: [{ ...todayTask, labels: [{ id: 'label-1', name: 'feature', color: '#7dbfb2' }] }],
    }));

    await renderPage();

    expect(await screen.findByText('feature')).toBeInTheDocument();
  });

  it('refetches, scrolls to today and offers a new-task field on the new day at midnight', async () => {
    const scrollIntoViewMock = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(today);
      await renderPage();

      await screen.findByText('Today task');
      const callsBeforeMidnight = mockFetchDaily.mock.calls.length;

      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      vi.setSystemTime(tomorrow);
      mockFetchDaily.mockResolvedValue(dailyView({ overdue: [], today: [] }));
      expect(capturedMidnightCb).toBeTypeOf('function');
      await act(async () => { capturedMidnightCb!(); });

      expect(mockFetchDaily.mock.calls.length).toBeGreaterThan(callsBeforeMidnight);
      expect(scrollIntoViewMock).toHaveBeenCalled();
      await waitFor(() => expect(document.querySelector(`[data-day-date="${dateKey(tomorrow)}"] [role="textbox"]`)).toBeInTheDocument());
    } finally {
      vi.useRealTimers();
    }
  });
});
