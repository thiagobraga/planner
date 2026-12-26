import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { typeText } from '../../test/editableText';
import { describe, it, expect, vi } from 'vitest';
import {
  baseInboxData,
  status,
  taskListMock,
  collectionBoardMock,
} from './helpers/inboxFixtures';
import { sampleTasks, createdTask } from '../../test/render';
import { basePreferences } from './helpers/inboxFixtures';
import { renderPage, createInboxHarness, inboxBeforeEach } from './helpers/inboxHarness';
import { trackMove, resetTrackedMoves } from '../../utils/moveEcho';
import {
  fetchInboxTasks,
  apiUpdateTask,
  apiToggleTask,
  apiDeleteTask,
  apiCreateSection,
  apiUpdateSection,
  apiDeleteSection,
  apiUpdatePreferences,
  fetchPreferences,
  fetchCollections,
} from '../../api/client';
import { apiCreateTask } from '../../api/tasks';
import { TaskList } from '../../components/TaskList';
import { useSync } from '../../hooks/useSync';
import type { SyncEvent } from '../../contracts/sync';
import { useTaskDrag } from '../../hooks/useTaskDrag';
import { useSectionDrag } from '../../hooks/useSectionDrag';

const mockFetchInboxTasks = vi.mocked(fetchInboxTasks);
const mockApiCreateTask = vi.mocked(apiCreateTask);
const mockApiUpdateTask = vi.mocked(apiUpdateTask);
const mockApiToggleTask = vi.mocked(apiToggleTask);
const mockApiDeleteTask = vi.mocked(apiDeleteTask);
const mockApiCreateSection = vi.mocked(apiCreateSection);
const mockApiUpdateSection = vi.mocked(apiUpdateSection);
const mockApiDeleteSection = vi.mocked(apiDeleteSection);
const mockApiUpdatePreferences = vi.mocked(apiUpdatePreferences);
const mockFetchPreferences = vi.mocked(fetchPreferences);
const mockFetchCollections = vi.mocked(fetchCollections);
const mockTaskList = vi.mocked(TaskList);
const mockUseSync = vi.mocked(useSync);
const mockUseTaskDrag = vi.mocked(useTaskDrag);
const mockUseSectionDrag = vi.mocked(useSectionDrag);

vi.mock('../../api/tasks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/tasks')>()),
  apiCreateTask: vi.fn(),
}));

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  fetchInboxTasks: vi.fn(),
  apiUpdateTask: vi.fn(),
  apiToggleTask: vi.fn(),
  apiDeleteTask: vi.fn(),
  apiCreateSection: vi.fn(),
  apiUpdateSection: vi.fn(),
  apiDeleteSection: vi.fn(),
  apiUpdatePreferences: vi.fn(),
  fetchPreferences: vi.fn(),
  fetchCollections: vi.fn(),
}));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ logout: vi.fn() }),
}));

vi.mock('../../hooks/useTaskDrag', () => ({
  useTaskDrag: vi.fn(),
}));

vi.mock('../../hooks/useSectionDrag', () => ({
  useSectionDrag: vi.fn(),
}));

vi.mock('../../hooks/useSync', () => ({
  useSync: vi.fn(),
}));


vi.mock('../../components/TaskList', () => ({
  TaskList: taskListMock,
}));

vi.mock('../../components/board/CollectionBoard', () => ({
  CollectionBoard: collectionBoardMock,
}));

function syncEvent(target: Pick<SyncEvent, 'entityType' | 'entityId'>): SyncEvent {
  return { id: 'evt-1', eventType: 'updated', userId: 'user-1', payload: {}, emittedAt: '2026-01-01T00:00:00Z', ...target };
}

const { taskListCalls, latestDragOptions, latestSectionDragOptions } = createInboxHarness({
  mockTaskList,
  mockUseTaskDrag,
  mockUseSectionDrag,
});

inboxBeforeEach({ mockFetchInboxTasks, mockApiCreateTask, mockApiUpdateTask, mockApiToggleTask,
    mockApiDeleteTask, mockApiCreateSection, mockApiUpdateSection, mockApiDeleteSection,
    mockApiUpdatePreferences, mockFetchPreferences, mockFetchCollections, mockTaskList,
    mockUseSync, mockUseTaskDrag, mockUseSectionDrag });

  function withBoardMode(mode: Record<string, string>) {
    mockFetchPreferences.mockResolvedValue({ ...basePreferences, boardViewModes: { 'col-1': mode } });
  }

  describe('view modes', () => {
    it('renders the board when the saved layout says so', async () => {
      mockFetchInboxTasks.mockResolvedValue({
        ...baseInboxData,
        inboxCollectionId: 'col-1',
        tasks: sampleTasks,
      });
      withBoardMode({ layout: 'columns', style: 'cards' });
      renderPage();

      const board = await screen.findByTestId('collection-board');
      expect(board).toHaveAttribute('data-collection-id', 'col-1');
      expect(board).toHaveAttribute('data-group-by', 'status');
      expect(screen.queryByTestId('task-list-collection:inbox')).not.toBeInTheDocument();
    });

    it('shows Columns in Notebook style with the grouping menu', async () => {
      mockFetchInboxTasks.mockResolvedValue({
        ...baseInboxData,
        inboxCollectionId: 'col-1',
        tasks: sampleTasks,
      });
      withBoardMode({ layout: 'columns' });
      renderPage();

      expect(await screen.findByTestId('collection-board')).toHaveAttribute('data-presentation', 'kanban-list');
      expect(screen.getByRole('button', { name: 'Group: Status' })).toBeInTheDocument();
    });

    it('switches to Columns from the View menu and saves it for the Inbox collection', async () => {
      mockFetchInboxTasks.mockResolvedValue({
        ...baseInboxData,
        inboxCollectionId: 'col-1',
        tasks: sampleTasks,
      });
      renderPage();
      await screen.findByText('Buy groceries');

      fireEvent.click(screen.getByRole('button', { name: 'View' }));
      fireEvent.click(screen.getByRole('menuitemradio', { name: /Columns/ }));

      await waitFor(() => expect(mockApiUpdatePreferences).toHaveBeenCalledWith({ boardViewModes: { 'col-1': { layout: 'columns' } } }));
    });

    it('toggles a task from the kanban board', async () => {
      mockFetchInboxTasks.mockResolvedValue({
        ...baseInboxData,
        inboxCollectionId: 'col-1',
        tasks: sampleTasks,
      });
      withBoardMode({ layout: 'columns', style: 'cards' });
      renderPage();

      const board = await screen.findByTestId('collection-board');
      expect(board).toHaveAttribute('data-collection-id', 'col-1');

      fireEvent.click(screen.getByTestId('board-toggle-task-1'));
      await waitFor(() => expect(mockApiToggleTask).toHaveBeenCalledWith('task-1', true));
    });

    it('ignores status grouping in list view and always lists by section', async () => {
      mockFetchInboxTasks.mockResolvedValue({
        ...baseInboxData,
        inboxCollectionId: 'col-1',
        statuses: [
          status(),
          status({ id: 'st-2', name: 'Done', color: '#c9483b', orderValue: 1 }),
        ],
        completionStatusId: 'st-2',
        tasks: [
          sampleTasks[0],
          { ...sampleTasks[1], parentTaskId: 'task-1' },
          { ...createdTask({ id: 'task-3', title: 'Shipped', statusId: 'st-2' }) },
        ],
      });
      mockApiCreateTask.mockResolvedValue(createdTask({ title: 'Ship it' }));
      renderPage();

      await screen.findByText('Buy groceries');
      expect(screen.queryByRole('heading', { name: 'Backlog' })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Done' })).not.toBeInTheDocument();

      const inboxTasks = taskListCalls('collection:inbox').at(-1)![0].tasks.map((t) => t.id);
      expect(inboxTasks).toEqual(expect.arrayContaining(['task-1', 'task-2', 'task-3']));

      const input = screen.getByRole('textbox', { name: 'New task…' });
      typeText(input, 'Ship it');
      fireEvent.keyDown(input, { key: 'Enter' });
      await waitFor(() =>
        expect(mockApiCreateTask).toHaveBeenCalledWith(
          expect.objectContaining({ title: 'Ship it' }),
        ),
      );
    });
  });

  describe('sync and drag wiring', () => {
    it('refetches the inbox on a task sync event, but ignores other entities', async () => {
      renderPage();
      await screen.findByText('Inbox');
      expect(mockFetchInboxTasks).toHaveBeenCalledTimes(1);

      const handler = mockUseSync.mock.calls.at(-1)![0];
      await act(async () => handler(syncEvent({ entityType: 'task', entityId: 'task-1' })));
      await waitFor(() => expect(mockFetchInboxTasks).toHaveBeenCalledTimes(2));

      await act(async () => handler(syncEvent({ entityType: 'section', entityId: 'section-1' })));
      expect(mockFetchInboxTasks).toHaveBeenCalledTimes(2);
    });

    it('skips the refetch when the event echoes an in-flight move', async () => {
      trackMove(['task-1']);
      renderPage();
      await screen.findByText('Inbox');
      expect(mockFetchInboxTasks).toHaveBeenCalledTimes(1);

      const handler = mockUseSync.mock.calls.at(-1)![0];
      await act(async () => handler(syncEvent({ entityType: 'task', entityId: 'task-1' })));
      expect(mockFetchInboxTasks).toHaveBeenCalledTimes(1);

      resetTrackedMoves();
    });

    it('refetches on drag errors and invalidates collections when a task leaves', async () => {
      renderPage();
      await screen.findByText('Inbox');
      expect(mockFetchInboxTasks).toHaveBeenCalledTimes(1);

      await act(async () => latestDragOptions().onError());
      await waitFor(() => expect(mockFetchInboxTasks).toHaveBeenCalledTimes(2));

      await act(async () => latestDragOptions().onMoved());
      await act(async () => latestSectionDragOptions().onError());
      await waitFor(() => expect(mockFetchInboxTasks).toHaveBeenCalledTimes(3));
    });
  });
