import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DailyRoute } from '../DailyRoutes';
import { dailyView } from '../../test/dailyFixtures';
import { queriesSettled } from '../../test/render';
import { I18nProvider } from '../../i18n/I18nContext';
import { PlannerDragProvider } from '../../contexts/PlannerDragContext';
import { apiReorganizeTasks, fetchDaily, fetchPreferences, fetchCollections } from '../../api/client';
import type { Preferences } from '../../types/api';

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  fetchDaily: vi.fn(),
  fetchPreferences: vi.fn(),
  fetchCollections: vi.fn(),
  apiReorganizeTasks: vi.fn(),
}));

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ logout: vi.fn() }) }));
vi.mock('../../hooks/useSync', () => ({ useSync: vi.fn() }));
vi.mock('../../hooks/useMidnightTimer', () => ({ useMidnightTimer: vi.fn() }));

const mockFetchDaily = vi.mocked(fetchDaily);
const mockFetchPreferences = vi.mocked(fetchPreferences);
const mockFetchCollections = vi.mocked(fetchCollections);

// Wednesday. Prefs are UTC, so "today" is this date whatever the machine zone.
const NOW = new Date('2026-10-07T12:00:00Z');

const preferences: Preferences = {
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
  collapsedCollectionIds: [],
  boardViewModes: {},
};

async function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <I18nProvider>
        <MemoryRouter initialEntries={[path]}>
          <PlannerDragProvider>
            <Routes>
              <Route path="/daily/:view" element={<DailyRoute />} />
              <Route path="*" element={<div data-testid="elsewhere" />} />
            </Routes>
          </PlannerDragProvider>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );
  const settled = () => queriesSettled(client);
  await settled();
  return { ...view, settled };
}

function requestedRanges(): string[] {
  return mockFetchDaily.mock.calls.map(([from, to]) => `${from}..${to}`);
}

describe('Daily asks for one range per view', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    mockFetchPreferences.mockResolvedValue(preferences);
    mockFetchCollections.mockResolvedValue([]);
    mockFetchDaily.mockImplementation(async (from, to) => ({ ...dailyView({}, '2026-10-07'), from, to }));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('list asks for today through the end of this week', async () => {
    await renderAt('/daily/list');

    await waitFor(() => expect(requestedRanges()).toEqual(['2026-10-07..2026-10-10']));
  });

  it('keeps the earlier days of this week visible, oldest first, each able to take a task', async () => {
    await renderAt('/daily/list');
    await waitFor(() => expect(mockFetchDaily).toHaveBeenCalledTimes(1));

    await waitFor(() => {
      const days = Array.from(document.querySelectorAll('[data-day-date]')).map((el) => el.getAttribute('data-day-date'));
      expect(days).toEqual(['2026-10-04', '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09', '2026-10-10']);
    });
    expect(document.querySelector('[data-day-date="2026-10-04"] [contenteditable]')).toBeInTheDocument();
    expect(document.querySelector('[data-day-date="migrate"]')).not.toBeInTheDocument();
  });

  it('shows all remaining days without a next-days control or saved toggle', async () => {
    window.localStorage.setItem('planner.daily.showUpcoming.v1', '0');
    await renderAt('/daily/list');
    await waitFor(() => expect(mockFetchDaily).toHaveBeenCalledTimes(1));

    await waitFor(() => expect(screen.getAllByLabelText('New task…')).toHaveLength(7));
    expect(document.querySelector('[data-day-date="2026-10-10"]')).toBeInTheDocument();

    fireEvent(window, new Event('toggle-upcoming'));
    expect(requestedRanges()).toEqual(['2026-10-07..2026-10-10']);
    expect(document.querySelector('[data-day-date="2026-10-10"]')).toBeInTheDocument();
  });

  it('/daily/columns asks for the visible week', async () => {
    await renderAt('/daily/columns');

    await waitFor(() => expect(requestedRanges()).toEqual(['2026-10-04..2026-10-10']));
  });

  it('keeps reorganize preview dates visible beyond the selected week and cancels without saving', async () => {
    mockFetchDaily.mockResolvedValue(dailyView({ today: Array.from({ length: 21 }, (_, i) => ({
      id: `task-${i}`,
      title: `Task ${i}`,
      priority: 4,
      collectionId: 'collection-1',
      isCompleted: false,
      orderValue: i,
      depth: 0,
      type: 'task' as const,
      dueDate: '2026-10-07',
    })) }, '2026-10-07'));
    await renderAt('/daily/list');
    await screen.findByText('Task 20');
    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Organize' }));

    expect(document.querySelector('[data-day-date="2026-10-11"]')).toHaveTextContent('Task 20');
    expect(screen.queryByLabelText(/Next days/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'No' }));

    expect(apiReorganizeTasks).not.toHaveBeenCalled();
    expect(document.querySelector('[data-day-date="2026-10-11"]')).not.toBeInTheDocument();
    expect(document.querySelector('[data-day-date="2026-10-07"]')).toHaveTextContent('Task 20');
  });

  it('shows Organize right-aligned on Migrate even with a single overdue task', async () => {
    mockFetchDaily.mockResolvedValue({
      from: '2026-10-07',
      to: '2026-10-10',
      today: '2026-10-07',
      overdue: [{
        id: 'overdue-1',
        title: 'Carry over task',
        priority: 4,
        collectionId: 'collection-1',
        isCompleted: false,
        orderValue: 0,
        type: 'task' as const,
        dueDate: '2026-10-01',
        depth: 0,
      }],
      days: [{ date: '2026-10-07', tasks: [] }],
    });
    await renderAt('/daily/list');
    await screen.findByText('Carry over task');

    const migrate = document.querySelector('[data-day-date="migrate"]') as HTMLElement;
    expect(migrate).toBeInTheDocument();
    const organizeButton = migrate.querySelector('button');
    expect(organizeButton).toHaveTextContent('Organize');
    fireEvent.click(organizeButton!);
    expect(document.querySelector('[data-day-date="2026-10-07"]')).toHaveTextContent('Carry over task');
  });

  it('fetches only the new week when the week changes', async () => {
    const { settled } = await renderAt('/daily/columns');
    await screen.findByTestId('daily-week-board');
    await waitFor(() => expect(mockFetchDaily).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await settled();
    expect(requestedRanges()).toEqual(['2026-10-04..2026-10-10', '2026-10-11..2026-10-17']);
  });

  it('list asks for the selected week once the week selector moves away from this one', async () => {
    const { settled } = await renderAt('/daily/list');
    await waitFor(() => expect(mockFetchDaily).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await settled();
    expect(requestedRanges().at(-1)).toBe('2026-10-11..2026-10-17');
    expect(screen.getAllByLabelText('New task…')).toHaveLength(7);
  });

  it.each(['list', 'columns'])('Today brings /daily/%s back to the current period', async (slug) => {
    const { settled } = await renderAt(`/daily/${slug}`);
    await waitFor(() => expect(mockFetchDaily).toHaveBeenCalledTimes(1));
    const first = requestedRanges()[0];

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await settled();
    expect(requestedRanges().at(-1)).not.toBe(first);

    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    await settled();
    expect(requestedRanges().at(-1)).toBe(first);
  });

  it('List · Month shows the Today button and asks for the whole visible month', async () => {
    mockFetchPreferences.mockResolvedValue({ ...preferences, dailyView: { style: 'notebook', range: 'month' } });
    await renderAt('/daily/list');

    expect(await screen.findByRole('button', { name: 'Today' })).toBeInTheDocument();
    await waitFor(() => expect(requestedRanges().at(-1)).toBe('2026-10-01..2026-10-31'));
  });

  it('List · Today asks only for today', async () => {
    mockFetchPreferences.mockResolvedValue({ ...preferences, dailyView: { style: 'notebook', range: 'today' } });
    await renderAt('/daily/list');

    await waitFor(() => expect(requestedRanges().at(-1)).toBe('2026-10-07..2026-10-07'));
    await waitFor(() => expect(screen.getAllByLabelText('New task…')).toHaveLength(1));
  });

  it('List · Upcoming looks 42 days ahead and leaves out empty days', async () => {
    mockFetchPreferences.mockResolvedValue({ ...preferences, dailyView: { style: 'notebook', range: 'upcoming' } });
    mockFetchDaily.mockImplementation(async (from, to) => ({
      ...dailyView({}, '2026-10-07'),
      from,
      to,
      days: [{ date: '2026-10-20', tasks: [{ id: 't', title: 'Dentist', priority: 4, collectionId: 'c', isCompleted: false, orderValue: 0, depth: 0, type: 'task', dueDate: '2026-10-20' }] }],
    }));
    await renderAt('/daily/list');

    await waitFor(() => expect(requestedRanges().at(-1)).toBe('2026-10-07..2026-11-17'));
    await screen.findByText('Dentist');
    const days = Array.from(document.querySelectorAll('[data-day-date]')).map((el) => el.getAttribute('data-day-date'));
    expect(days).toEqual(['2026-10-07', '2026-10-20']);
  });

  it('Columns · 3 days asks for three days from today', async () => {
    mockFetchPreferences.mockResolvedValue({ ...preferences, dailyView: { style: 'cards', range: 'd3' } });
    await renderAt('/daily/columns');

    await waitFor(() => expect(requestedRanges().at(-1)).toBe('2026-10-07..2026-10-09'));
  });

  it('opens the week of the preferred time zone, not the machine zone', async () => {
    // 01:00 UTC on Sunday is still Saturday in São Paulo, so the week is the previous one.
    vi.setSystemTime(new Date('2026-10-11T01:00:00Z'));
    mockFetchPreferences.mockResolvedValue({ ...preferences, timeZone: 'America/Sao_Paulo' });

    await renderAt('/daily/columns');

    // The first request can use the machine zone before preferences arrive; the last one is the shown week.
    await waitFor(() => expect(requestedRanges().at(-1)).toBe('2026-10-04..2026-10-10'));
  });
});
