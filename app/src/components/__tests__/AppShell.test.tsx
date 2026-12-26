import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { useLocation } from 'react-router';
import { AppShell } from '../AppShell';
import { useTaskDetailStore } from '../../stores/taskDetailStore';
import { useTaskSelectionStore } from '../../stores/taskSelectionStore';
import { QuickAdd } from '../QuickAdd';
import { createTaskFromDraft } from '../../api/naturalInputCreate';
import type { ApiTask } from '../../types/api';
import type { NaturalInputSubmission } from '../../types/naturalInput';
import { updateDocumentThemeColor } from '../../utils/theme';
import { matchKey } from '../../hooks/shortcuts';

const mockUseQuery = vi.hoisted(() => vi.fn());
const mockInvalidateQueries = vi.hoisted(() => vi.fn());

vi.mock('react-router', () => ({
  Outlet: vi.fn(() => <div data-testid="outlet-content">Outlet content</div>),
  useNavigate: vi.fn(() => vi.fn()),
  useLocation: vi.fn(() => ({ pathname: '/daily' })),
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: mockUseQuery,
  useQueryClient: vi.fn(() => ({
    invalidateQueries: mockInvalidateQueries,
    removeQueries: vi.fn(),
    setQueryData: vi.fn(),
  })),
  QueryClient: vi.fn(),
  QueryClientProvider: vi.fn(({ children }: { children: React.ReactNode }) => <>{children}</>),
}));

vi.mock('../../contexts/PlannerDragContext', () => ({
  PlannerDragProvider: vi.fn(({ children }: { children: React.ReactNode }) => <>{children}</>),
}));

vi.mock('../../api/client', () => ({
  fetchPreferences: vi.fn(),
  fetchCollections: vi.fn(),
}));

vi.mock('../../api/naturalInputCreate', () => ({ createTaskFromDraft: vi.fn() }));

vi.mock('../nav/TopBar', () => ({
  TopBar: vi.fn(() => <div data-testid="topbar" />),
  NAV_ITEMS: [
    { to: '/daily', labelKey: 'nav.daily', Icon: () => null },
    { to: '/inbox', labelKey: 'nav.inbox', Icon: () => null },
    { to: '/habits', labelKey: 'nav.habits', Icon: () => null },
    { to: '/monthly', labelKey: 'nav.monthly', Icon: () => null },
  ],
}));

vi.mock('../QuickAdd', () => ({
  QuickAdd: vi.fn(() => null),
}));

vi.mock('../collections/CollectionsSidebar', () => ({ CollectionsSidebar: () => null }));

vi.mock('../detail/TaskDetailHost', () => ({ TaskDetailHost: () => null }));

vi.mock('../SearchOverlay', () => ({
  SearchOverlay: vi.fn(() => null),
}));

vi.mock('../../hooks/useSync', () => ({
  useSync: vi.fn(),
}));

// The real hook starts a REST version check at module scope, which fetches
// /api/v1/version against happy-dom's localhost:3000 and logs ECONNREFUSED
// noise. The page shell has no use for the update banner here.
vi.mock('../../hooks/useVersionCheck', () => ({
  useVersionCheck: () => false,
}));

vi.mock('../../utils/fontLoader', () => ({
  ensureFontLoaded: vi.fn(),
}));

vi.mock('../../utils/theme', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/theme')>()),
  updateDocumentThemeColor: vi.fn(),
}));

vi.mock('../../hooks/shortcuts', () => ({
  matchKey: vi.fn(() => ({ action: null, nextState: {} })),
  createMatcherState: vi.fn(() => ({})),
  DEFAULT_BINDINGS: {},
}));

const defaultPreferences = {
  userId: 'user-1',
  timeZone: 'UTC',
  weekStart: 'monday',
  theme: 'light',
  notificationsEnabled: false,
  font: 'lora',
  showDots: true,
  background: 'beige',
  smallCaps: false,
  hideCompletedTasks: false,
  showNotes: true,
};

describe('AppShell', () => {
  beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseQuery.mockReturnValue({ data: defaultPreferences });
    vi.mocked(useLocation).mockReturnValue({ pathname: '/daily' } as ReturnType<typeof useLocation>);
    vi.mocked(createTaskFromDraft).mockImplementation(async ({ collectionId, newCollectionName }, place) =>
      ({ collectionId: collectionId ?? newCollectionName ?? place?.collectionId }) as ApiTask);
  });

  describe('quick add', () => {
    const submission = { title: 'Buy paper', dueTime: '18:00', labelIds: [], newTagNames: [] };

    async function quickAdd(pathname: string, typed: NaturalInputSubmission = submission) {
      vi.mocked(useLocation).mockReturnValue({ pathname } as ReturnType<typeof useLocation>);
      render(<AppShell />);
      await act(async () => {
        await vi.mocked(QuickAdd).mock.lastCall?.[0].onSubmit(typed, 'note');
      });
    }

    it.each([
      ['the current collection', '/collection/collection-1', {}, 'collection-1', ['collection', 'collection-1']],
      ['the typed collection', '/collection/collection-1', { collectionId: 'collection-2' }, 'collection-1', ['collection', 'collection-2']],
      ['a collection created for the task', '/collection/collection-1', { newCollectionName: 'garden' }, 'collection-1', ['collection', 'garden']],
      ['the inbox outside a collection', '/inbox', {}, undefined, ['inbox']],
    ])('adds a quick task and refreshes %s', async (_, pathname, typed, collectionId, queryKey) => {
      await quickAdd(pathname, { ...submission, ...typed });

      expect(createTaskFromDraft).toHaveBeenCalledExactlyOnceWith({ ...submission, ...typed }, { type: 'note', collectionId });
      expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey });
    });

    it('announces the created task to the open page', async () => {
      const onCreated = vi.fn();
      window.addEventListener('task-created', onCreated);
      await quickAdd('/daily');
      window.removeEventListener('task-created', onCreated);
      expect(onCreated).toHaveBeenCalledTimes(1);
    });
  });

  it('asks before Back leaves the installed Android app', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const userAgent = vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Android');
    window.history.replaceState({ idx: 0 }, '');
    render(<AppShell />);

    fireEvent.popState(window);
    expect(screen.getByText('Press back again to exit')).toBeInTheDocument();

    vi.unstubAllGlobals();
    userAgent.mockRestore();
    window.history.replaceState(null, '');
  });

  it('applies font class from preferences', () => {
    mockUseQuery.mockReturnValue({
      data: { ...defaultPreferences, font: 'hubballi' },
    });
    const { unmount } = render(<AppShell />);
    expect(document.body).toHaveClass('font-hubballi');
    unmount();
    expect(document.body).not.toHaveClass('font-hubballi');
  });

  it('closes task details and clears selection on outside click and Escape, but ignores clicks inside the panel or card', () => {
    const close = vi.fn();
    useTaskDetailStore.setState({ taskId: 'task-1', navigator: { open: vi.fn(), openPage: vi.fn(), close }, origin: null, leaveGuard: null });
    useTaskSelectionStore.getState().selectTask('task-1', false);

    render(<AppShell />);

    const card = document.createElement('div');
    card.dataset.cardId = 'task-1';
    document.body.appendChild(card);
    const panel = document.createElement('aside');
    panel.className = 'detail-panel';
    document.body.appendChild(panel);
    try {
      fireEvent.pointerDown(card, { button: 0 });
      fireEvent.pointerDown(panel, { button: 0 });
      expect(close).not.toHaveBeenCalled();
      expect(useTaskSelectionStore.getState().selectedTaskIds.has('task-1')).toBe(true);

      fireEvent.pointerDown(screen.getByTestId('outlet-content'), { button: 0 });
      expect(close).toHaveBeenCalledTimes(1);
      expect(useTaskSelectionStore.getState().selectedTaskIds.size).toBe(0);

      useTaskSelectionStore.getState().selectTask('task-1', false);
      vi.mocked(matchKey).mockReturnValueOnce({ action: 'dialog:close', nextState: { pendingChord: null } });
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(close).toHaveBeenCalledTimes(2);
      expect(useTaskSelectionStore.getState().selectedTaskIds.size).toBe(0);
    } finally {
      card.remove();
      panel.remove();
      useTaskDetailStore.setState({ taskId: null, navigator: null, origin: null, leaveGuard: null });
      useTaskSelectionStore.getState().clearSelection();
    }
  });

  it('returns keyboard focus to the origin after Escape closes details', async () => {
    const origin = document.createElement('button');
    document.body.appendChild(origin);
    useTaskDetailStore.setState({
      taskId: 'task-1',
      navigator: { open: vi.fn(), openPage: vi.fn(), close: vi.fn() },
      origin,
      leaveGuard: null,
    });
    render(<AppShell />);
    try {
      vi.mocked(matchKey).mockReturnValueOnce({ action: 'dialog:close', nextState: { pendingChord: null } });
      fireEvent.keyDown(window, { key: 'Escape' });
      await waitFor(() => expect(origin).toHaveFocus());
    } finally {
      origin.remove();
      useTaskDetailStore.setState({ taskId: null, navigator: null, origin: null, leaveGuard: null });
    }
  });

  describe('theme', () => {
    beforeEach(() => {
      localStorage.clear();
    });

    it('puts the chosen theme on <html> and the browser chrome', () => {
      mockUseQuery.mockReturnValue({ data: { ...defaultPreferences, background: 'dark' } });

      render(<AppShell />);

      expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
      expect(updateDocumentThemeColor).toHaveBeenLastCalledWith('dark');
    });

    it('removes the theme on unmount so logged-out screens stay beige', () => {
      mockUseQuery.mockReturnValue({ data: { ...defaultPreferences, background: 'dark' } });

      const { unmount } = render(<AppShell />);
      unmount();

      expect(document.documentElement).not.toHaveAttribute('data-theme');
      expect(updateDocumentThemeColor).toHaveBeenLastCalledWith('beige');
    });

    it('keeps the loaded theme on the next load until preferences arrive', () => {
      mockUseQuery.mockReturnValue({ data: { ...defaultPreferences, background: 'nord-light' } });
      render(<AppShell />).unmount();
      mockUseQuery.mockReturnValue({ data: undefined });

      render(<AppShell />);

      expect(document.documentElement).toHaveAttribute('data-theme', 'nord-light');
    });

    it('switches themes without flashing beige in between', () => {
      mockUseQuery.mockReturnValue({ data: { ...defaultPreferences, background: 'dark' } });
      const { rerender } = render(<AppShell />);
      vi.mocked(updateDocumentThemeColor).mockClear();

      mockUseQuery.mockReturnValue({ data: { ...defaultPreferences, background: 'nord-dark' } });
      rerender(<AppShell />);

      expect(updateDocumentThemeColor).toHaveBeenCalledTimes(1);
      expect(updateDocumentThemeColor).toHaveBeenCalledWith('nord-dark');
      expect(document.documentElement).toHaveAttribute('data-theme', 'nord-dark');
    });
  });
});
