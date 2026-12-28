import { fireEvent, screen, waitFor } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { typeText } from '../../test/editableText';
import { describe, it, expect, vi } from 'vitest';
import {
  basePreferences,
  baseInboxData,
  section,
  taskListMock,
  collectionBoardMock,
} from './helpers/inboxFixtures';
import { sampleTasks, createdTask, createTestQueryClient, queriesSettled } from '../../test/render';
import type { Preferences } from '../../types/api';
import { renderPage, inboxList, inboxBeforeEach } from './helpers/inboxHarness';
import {
  fetchInboxTasks,
  apiMoveTask,
  apiToggleTask,
  apiDeleteTask,
  apiCreateSection,
  apiUpdateSection,
  apiDeleteSection,
  apiUpdatePreferences,
  fetchPreferences,
  fetchCollections,
} from '../../api/client';
import { apiCreateTask, apiUpdateTask } from '../../api/tasks';
import { TaskList } from '../../components/TaskList';
import { useSync } from '../../hooks/useSync';
import { useTaskDrag } from '../../hooks/useTaskDrag';
import { useSectionDrag } from '../../hooks/useSectionDrag';

const mockFetchInboxTasks = vi.mocked(fetchInboxTasks);
const mockApiCreateTask = vi.mocked(apiCreateTask);
const mockApiUpdateTask = vi.mocked(apiUpdateTask);
const mockApiMoveTask = vi.mocked(apiMoveTask);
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
  apiUpdateTask: vi.fn(),
}));

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  fetchInboxTasks: vi.fn(),
  apiMoveTask: vi.fn(),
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

inboxBeforeEach({ mockFetchInboxTasks, mockApiCreateTask, mockApiUpdateTask, mockApiMoveTask, mockApiToggleTask,
    mockApiDeleteTask, mockApiCreateSection, mockApiUpdateSection, mockApiDeleteSection,
    mockApiUpdatePreferences, mockFetchPreferences, mockFetchCollections, mockTaskList,
    mockUseSync, mockUseTaskDrag, mockUseSectionDrag });

describe('InboxPage', () => {
  it('does not focus the new-task field when opening Inbox', async () => {
    renderPage();

    const input = await screen.findByRole('textbox', { name: 'New task…' });
    await waitFor(() => expect(mockFetchInboxTasks).toHaveBeenCalled());
    expect(input).not.toHaveFocus();
    fireEvent.click(screen.getByText('Inbox'));
    expect(input).toHaveFocus();
  });

  it('shows a loading state (empty task list, header, and input) while the inbox query is pending', () => {
    mockFetchInboxTasks.mockReturnValueOnce(new Promise(() => {}));
    renderPage();

    expect(screen.getByText('Inbox')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'New task…' })).toBeInTheDocument();
    expect(inboxList().querySelectorAll('[role="listitem"]')).toHaveLength(0);
  });

  it('hydrates the task list when mounting with fresh inbox cache data', () => {
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    client.setQueryData(['inbox'], {
      ...baseInboxData,
      tasks: sampleTasks,
      collectionId: 'col-1',
    });

    renderPage(client);

    expect(screen.getByText('Buy groceries')).toBeInTheDocument();
    expect(screen.getByText('Write tests')).toBeInTheDocument();
  });

  describe('task creation', () => {
    it('passes a parsed recurrence rule to the API', async () => {
      mockApiCreateTask.mockResolvedValue(createdTask({ title: 'Walk' }));
      renderPage();

      const input = await screen.findByRole('textbox', { name: 'New task…' });
      typeText(input, 'Walk every day');
      fireEvent.keyDown(input, { key: 'Enter' });

      await waitFor(() =>
        expect(mockApiCreateTask).toHaveBeenCalledWith(
          expect.objectContaining({ title: 'Walk', recurrenceRule: { type: 'daily', interval: 1 } }),
        ),
      );
    });

    it('creates nothing from a field left empty or blank', async () => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, inboxCollectionId: 'col-1', sections: [section()] });
      renderPage();
      await screen.findByLabelText('Work');

      for (const input of screen.getAllByRole('textbox', { name: 'New task…' })) {
        fireEvent.blur(input);
        fireEvent.keyDown(input, { key: 'Enter' });
        typeText(input, '   ');
        fireEvent.keyDown(input, { key: 'Enter' });
      }

      expect(mockApiCreateTask).not.toHaveBeenCalled();
      expect(screen.queryByTestId(/^task-item-temp-/)).not.toBeInTheDocument();
    });

    it('creates the typed task once when the field loses focus after Enter or without it', async () => {
      mockApiCreateTask.mockResolvedValue(createdTask({ title: 'Call mom' }));
      renderPage();

      const input = await screen.findByRole('textbox', { name: 'New task…' });
      typeText(input, 'Call mom');
      fireEvent.blur(input);

      expect(await screen.findByTestId('task-item-created-1')).toBeInTheDocument();
      expect(input).toBeEmptyDOMElement();

      typeText(input, 'Once');
      fireEvent.keyDown(input, { key: 'Enter' });
      fireEvent.blur(input);

      await waitFor(() => expect(mockApiCreateTask).toHaveBeenCalledTimes(2));
    });
  });

  describe('editing', () => {
    function serverMovedOn() {
      mockFetchInboxTasks.mockResolvedValue({
        ...baseInboxData,
        tasks: [sampleTasks[0], { ...sampleTasks[1], title: 'Write more tests' }],
        collectionId: 'col-1',
      });
    }

    it('deletes the task when the edited title is blanked', async () => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: sampleTasks, collectionId: 'col-1' });
      mockApiDeleteTask.mockResolvedValue(undefined);
      renderPage();

      await screen.findByText('Buy groceries');
      fireEvent.click(screen.getByTestId('commit-blank-task-1'));

      await waitFor(() => expect(mockApiDeleteTask).toHaveBeenCalledWith('task-1'));
      expect(screen.queryByTestId('task-item-task-1')).not.toBeInTheDocument();
    });

    it.each(['commit-blank-task-1', 'delete-task-1'])('reloads the server rows when the delete from %s fails', async (control) => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: sampleTasks, collectionId: 'col-1' });
      mockApiDeleteTask.mockRejectedValue(new Error('boom'));
      renderPage();

      await screen.findByText('Buy groceries');
      serverMovedOn();
      fireEvent.click(screen.getByTestId(control));

      expect(await screen.findByText('Write more tests')).toBeInTheDocument();
      expect(screen.getByTestId('task-item-task-1')).toBeInTheDocument();
    });

    it('committing a temp task creates it with its projected position', async () => {
      mockFetchInboxTasks.mockResolvedValue({
        ...baseInboxData,
        inboxCollectionId: 'col-1',
        sections: [section()],
        tasks: [
          { ...sampleTasks[0], sectionId: 'section-1' },
          { ...sampleTasks[1], sectionId: 'section-1', parentTaskId: 'task-1' },
        ],
      });
      mockApiCreateTask.mockResolvedValue(createdTask({ title: 'Edited title', sectionId: 'section-1' }));
      renderPage();

      await screen.findByText('Buy groceries');
      fireEvent.click(screen.getByTestId('add-below-task-2'));
      const temp = await screen.findByTestId(/^task-item-temp-/);

      fireEvent.click(screen.getByTestId(`commit-${temp.dataset.taskId}`));
      await waitFor(() =>
        expect(mockApiCreateTask).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Edited title',
            type: 'task',
            sectionId: 'section-1',
            parentTaskId: 'task-1',
            depth: 0,
          }),
        ),
      );
    });

    it('drops the temp row when committing a new task fails', async () => {
      mockFetchInboxTasks.mockResolvedValue({
        ...baseInboxData,
        inboxCollectionId: 'col-1',
        tasks: sampleTasks,
      });
      mockApiCreateTask.mockRejectedValue(new Error('boom'));
      renderPage();

      await screen.findByText('Buy groceries');
      fireEvent.click(screen.getByTestId('add-below-task-1'));
      const temp = await screen.findByTestId(/^task-item-temp-/);

      fireEvent.click(screen.getByTestId(`commit-${temp.dataset.taskId}`));
      await waitFor(() =>
        expect(screen.queryByTestId(/^task-item-temp-/)).not.toBeInTheDocument(),
      );
      expect(screen.getByTestId('task-item-task-1')).toBeInTheDocument();
    });

    it.each([
      ['convert-task-1', 'note'],
      ['convert-event-task-1', 'event'],
    ])('saves the type chosen with %s', async (control, type) => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: sampleTasks, collectionId: 'col-1' });
      renderPage();

      await screen.findByText('Buy groceries');
      fireEvent.click(screen.getByTestId(control));

      await waitFor(() => expect(mockApiUpdateTask).toHaveBeenCalledWith('task-1', { type }));
      expect(screen.getByTestId('task-type-task-1')).toHaveTextContent(type);
    });

    it('keeps a blank row local while it is converted, indented, completed and deleted', async () => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: sampleTasks, collectionId: 'col-1' });
      renderPage();

      await screen.findByText('Buy groceries');
      fireEvent.click(screen.getByTestId('add-below-task-2'));
      const tempId = (await screen.findByTestId(/^task-item-temp-/)).dataset.taskId!;

      fireEvent.click(screen.getByTestId(`convert-${tempId}`));
      expect(screen.getByTestId(`task-type-${tempId}`)).toHaveTextContent('note');
      fireEvent.click(screen.getByTestId(`indent-${tempId}`));
      fireEvent.click(screen.getByTestId(`toggle-${tempId}`));
      expect(screen.getByTestId(`task-item-${tempId}`)).toBeInTheDocument();
      fireEvent.click(screen.getByTestId(`delete-${tempId}`));

      expect(screen.queryByTestId(`task-item-${tempId}`)).not.toBeInTheDocument();
      expect(mockApiUpdateTask).not.toHaveBeenCalled();
      expect(mockApiMoveTask).not.toHaveBeenCalled();
      expect(mockApiToggleTask).not.toHaveBeenCalled();
      expect(mockApiDeleteTask).not.toHaveBeenCalled();
    });

    it('cancelling a blank row removes it', async () => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: sampleTasks, collectionId: 'col-1' });
      renderPage();

      await screen.findByText('Buy groceries');
      fireEvent.click(screen.getByTestId('add-below-task-1'));
      const tempId = (await screen.findByTestId(/^task-item-temp-/)).dataset.taskId!;

      fireEvent.click(screen.getByTestId(`cancel-edit-${tempId}`));
      expect(screen.queryByTestId(`task-item-${tempId}`)).not.toBeInTheDocument();
    });

    it('reloads the server rows when converting fails', async () => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: sampleTasks, collectionId: 'col-1' });
      mockApiUpdateTask.mockRejectedValue(new Error('boom'));
      renderPage();

      await screen.findByText('Buy groceries');
      serverMovedOn();
      fireEvent.click(screen.getByTestId('convert-task-1'));

      expect(await screen.findByText('Write more tests')).toBeInTheDocument();
      expect(screen.getByTestId('task-type-task-1')).not.toHaveTextContent('note');
    });

    it('deletes a task through the API and focuses the previous row', async () => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: sampleTasks, collectionId: 'col-1' });
      mockApiDeleteTask.mockResolvedValue(undefined);
      renderPage();

      await screen.findByText('Buy groceries');
      fireEvent.click(screen.getByTestId('delete-task-1'));

      await waitFor(() => expect(mockApiDeleteTask).toHaveBeenCalledWith('task-1'));
      expect(screen.queryByTestId('task-item-task-1')).not.toBeInTheDocument();
      await waitFor(() => expect(document.activeElement).toHaveAttribute('data-task-id', 'task-2'));
    });

    it('falls back to focusing the add input when deleting the last task', async () => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: [sampleTasks[0]], collectionId: 'col-1' });
      mockApiDeleteTask.mockResolvedValue(undefined);
      renderPage();

      await screen.findByText('Buy groceries');
      fireEvent.click(screen.getByTestId('delete-task-1'));

      await waitFor(() =>
        expect(document.activeElement?.className).toContain('task-add-input'),
      );
    });

    it('indents a task under its previous sibling and unindents it again', async () => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: sampleTasks, collectionId: 'col-1' });
      mockApiMoveTask.mockResolvedValueOnce({ moved: [{ id: 'task-2', parentTaskId: 'task-1', collectionId: 'col-1', dueDate: null, orderValue: 0, depth: 1, statusId: null, priority: 4, isCompleted: true }], reordered: [] });
      mockApiMoveTask.mockResolvedValueOnce({ moved: [{ id: 'task-2', parentTaskId: null, collectionId: 'col-1', dueDate: null, orderValue: 2, depth: 0, statusId: null, priority: 4, isCompleted: true }], reordered: [] });
      renderPage();

      await screen.findByText('Buy groceries');
      fireEvent.click(screen.getByTestId('unindent-task-1'));
      expect(mockApiMoveTask).not.toHaveBeenCalled();

      fireEvent.click(screen.getByTestId('indent-task-2'));
      await waitFor(() =>
        expect(mockApiMoveTask).toHaveBeenCalledWith('task-2', expect.objectContaining({ parentTaskId: 'task-1', position: 0, scope: { kind: 'collection', collectionId: 'col-1' } })),
      );

      fireEvent.click(screen.getByTestId('unindent-task-2'));
      await waitFor(() =>
        expect(mockApiMoveTask).toHaveBeenCalledWith('task-2', expect.objectContaining({ parentTaskId: null, position: 1 })),
      );
    });

    it('shows both menu actions and disables directions that cannot move', async () => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: sampleTasks, inboxCollectionId: 'col-1' });
      renderPage();
      await screen.findByText('Buy groceries');
      fireEvent.click(screen.getByTestId('context-task-1'));
      expect(screen.getByRole('menuitem', { name: 'Indent' })).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('menuitem', { name: 'Unindent' })).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(screen.getByTestId('context-task-2'));
      expect(screen.getByRole('menuitem', { name: 'Indent' })).toHaveAttribute('aria-disabled', 'false');
      expect(screen.getByRole('menuitem', { name: 'Unindent' })).toHaveAttribute('aria-disabled', 'true');
    });

    it('refetches when an indent update fails', async () => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: sampleTasks, collectionId: 'col-1' });
      mockApiMoveTask.mockRejectedValue(new Error('boom'));
      renderPage();

      await screen.findByText('Buy groceries');
      fireEvent.click(screen.getByTestId('indent-task-2'));

      await waitFor(() => expect(mockFetchInboxTasks).toHaveBeenCalledTimes(2));
      expect(await screen.findByRole('alert')).toHaveTextContent('Could not move task');
      expect(screen.getByTestId('task-item-task-2')).toBeInTheDocument();
    });
  });

  describe('completion', () => {
    it('completes an open task and reopens a completed one', async () => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: sampleTasks, collectionId: 'col-1' });
      renderPage();

      await screen.findByText('Buy groceries');
      fireEvent.click(screen.getByTestId('toggle-task-1'));
      fireEvent.click(screen.getByTestId('toggle-task-2'));

      await waitFor(() => expect(mockApiToggleTask).toHaveBeenCalledWith('task-1', true));
      expect(mockApiToggleTask).toHaveBeenCalledWith('task-2', false);
    });

    it('toggles before the preferences query resolves', async () => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: sampleTasks, collectionId: 'col-1' });
      mockApiToggleTask.mockResolvedValue({ ...sampleTasks[0], isCompleted: true });
      let resolvePrefs!: (value: Preferences) => void;
      mockFetchPreferences.mockReturnValue(
        new Promise((resolve) => {
          resolvePrefs = resolve;
        }),
      );
      renderPage();

      await screen.findByText('Buy groceries');
      fireEvent.click(screen.getByTestId('toggle-task-1'));

      await waitFor(() => expect(mockApiToggleTask).toHaveBeenCalledWith('task-1', true));
      resolvePrefs(basePreferences);
    });

    it('brings a hidden completed task back when the request fails', async () => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: sampleTasks, collectionId: 'col-1' });
      mockFetchPreferences.mockResolvedValue({ ...basePreferences, hideCompletedTasks: true });
      let fail!: (reason: Error) => void;
      mockApiToggleTask.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
      const client = createTestQueryClient();
      renderPage(client);

      await screen.findByText('Buy groceries');
      await queriesSettled(client);
      fireEvent.click(screen.getByTestId('toggle-task-1'));
      await waitFor(() => expect(screen.queryByTestId('task-item-task-1')).not.toBeInTheDocument());

      fail(new Error('boom'));
      expect(await screen.findByTestId('task-item-task-1')).toBeInTheDocument();
    });

    it('removes the row when hideCompletedTasks is on and a task is completed', async () => {
      mockFetchInboxTasks.mockResolvedValue({ ...baseInboxData, tasks: sampleTasks, collectionId: 'col-1' });
      mockFetchPreferences.mockResolvedValue({ ...basePreferences, hideCompletedTasks: true });
      mockApiToggleTask.mockResolvedValue({ ...sampleTasks[0], isCompleted: true });
      renderPage();

      await screen.findByText('Buy groceries');
      await waitFor(() => expect(screen.getByTestId('toggle-task-1')).toBeInTheDocument());
      fireEvent.click(screen.getByTestId('toggle-task-1'));

      await waitFor(() => expect(mockApiToggleTask).toHaveBeenCalledWith('task-1', true));
      await waitFor(() =>
        expect(screen.queryByTestId('task-item-task-1')).not.toBeInTheDocument(),
      );
    });
  });

  it('focuses the add input when clicking the page background', async () => {
    const { container } = renderPage();

    fireEvent.click(container.querySelector('.inbox-page')!);
    await waitFor(() =>
      expect(document.activeElement?.className).toContain('task-add-input'),
    );
  });
});
