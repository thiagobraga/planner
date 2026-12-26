import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { typeText } from '../../test/editableText';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CollectionsPage } from '../CollectionsPage';
import {
  fetchCollectionView,
  fetchCollections,
  fetchPreferences,
  apiToggleTask,
  apiUpdateTask,
  apiDeleteTask,
  apiDeleteSection,
  apiUpdatePreferences,
  apiUpdateCollection,
  apiCreateCollection,
  apiDeleteCollection,
  fetchSavedColors,
  apiAddSavedColor,
} from '../../api/client';
import { apiCreateTask } from '../../api/tasks';

const mockFetchCollectionView = vi.mocked(fetchCollectionView);
const mockFetchCollections = vi.mocked(fetchCollections);
const mockFetchPreferences = vi.mocked(fetchPreferences);
const mockApiCreateTask = vi.mocked(apiCreateTask);
const mockApiToggleTask = vi.mocked(apiToggleTask);
const mockApiUpdateTask = vi.mocked(apiUpdateTask);
const mockApiDeleteTask = vi.mocked(apiDeleteTask);
const mockApiDeleteSection = vi.mocked(apiDeleteSection);
const mockApiUpdatePreferences = vi.mocked(apiUpdatePreferences);
const mockApiUpdateCollection = vi.mocked(apiUpdateCollection);
const mockApiCreateCollection = vi.mocked(apiCreateCollection);
const mockApiDeleteCollection = vi.mocked(apiDeleteCollection);
const mockFetchSavedColors = vi.mocked(fetchSavedColors);
const mockApiAddSavedColor = vi.mocked(apiAddSavedColor);
const taskListMock = vi.hoisted(() =>
  vi.fn(
    ({
      tasks,
      onTaskToggle,
    }: {
      tasks: { id: string; title: string; labels?: unknown[] }[];
      onTaskToggle?: (id: string) => void;
    }) => (
      <div data-testid="task-list">
        {tasks.map((t, i) => (
          <div key={i}>
            <span>{t.title}</span>
            {onTaskToggle && (
              <button type="button" onClick={() => onTaskToggle(t.id)}>
                Toggle {t.title}
              </button>
            )}
          </div>
        ))}
      </div>
    ),
  ),
);

vi.mock('../../api/tasks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/tasks')>()),
  apiCreateTask: vi.fn(),
}));

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  fetchCollectionView: vi.fn(),
  fetchCollections: vi.fn(),
  fetchPreferences: vi.fn(),
  apiToggleTask: vi.fn(),
  apiUpdateTask: vi.fn(),
  apiDeleteTask: vi.fn(),
  apiDeleteSection: vi.fn(),
  apiUpdatePreferences: vi.fn(),
  apiUpdateCollection: vi.fn(),
  apiCreateCollection: vi.fn(),
  apiDeleteCollection: vi.fn(),
  fetchSavedColors: vi.fn(),
  apiAddSavedColor: vi.fn(),
}));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ logout: vi.fn() }),
}));

vi.mock('../../hooks/useTaskDrag', () => ({
  useTaskDrag: vi.fn(() => ({ activeDragId: null })),
}));

vi.mock('../../hooks/useSectionDrag', () => ({
  useSectionDrag: vi.fn(),
}));

vi.mock('../../components/TaskList', () => ({
  TaskList: taskListMock,
}));

const collectionViewData = {
  collection: { id: 'test-collection-id', name: 'Test Collection', color: '#d56b64', isInbox: false },
  tasks: [
    {
      id: 'task-1',
      title: 'Task 1',
      collectionId: 'test-collection-id',
      priority: 4,
      isCompleted: false,
      orderValue: 1,
      type: 'task' as const,
      depth: 0,
    },
  ],
  collectionId: 'test-collection-id',
  sections: [],
  statuses: [],
  completionStatusId: null,
  boardOrder: { status: {}, priority: {} },
};

const defaultPreferences = {
  userId: 'user-1',
  locale: 'en' as const,
  timeZone: 'UTC',
  weekStart: 'monday' as const,
  theme: 'light' as const,
  notificationsEnabled: false,
  font: 'lora' as const,
  showDots: true,
  background: 'beige' as const,
  smallCaps: false,
  hideCompletedTasks: false,
  showNotes: true,
  collapsedCollectionIds: [],
  boardViewModes: {},
};

function renderPage(initialPath = '/collection/test-collection-id') {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/collection/:id" element={<CollectionsPage />} />
          <Route path="/daily" element={<div>Daily Destination</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockFetchCollectionView.mockReset();
  mockFetchCollections.mockReset();
  mockFetchPreferences.mockReset();
  mockApiCreateTask.mockReset();
  mockApiToggleTask.mockReset();
  mockApiUpdateTask.mockReset();
  mockApiDeleteTask.mockReset();
  mockApiDeleteSection.mockReset();
  mockApiUpdatePreferences.mockReset();
  mockApiUpdateCollection.mockReset();
  mockApiCreateCollection.mockReset();
  mockApiDeleteCollection.mockReset();
  mockFetchSavedColors.mockReset();
  mockApiAddSavedColor.mockReset();
  taskListMock.mockClear();

  mockFetchCollectionView.mockResolvedValue(collectionViewData);
  mockFetchCollections.mockResolvedValue([]);
  mockFetchPreferences.mockResolvedValue(defaultPreferences);
  mockFetchSavedColors.mockResolvedValue([]);
  mockApiAddSavedColor.mockResolvedValue([]);
});

describe('CollectionsPage', () => {
  it('creates the typed task in the collection when the field loses focus', async () => {
    mockApiCreateTask.mockResolvedValue({ id: 'created-1', title: 'Draft spec', collectionId: 'test-collection-id' } as Awaited<ReturnType<typeof apiCreateTask>>);
    renderPage();

    await screen.findByText('Test Collection');
    const input = await screen.findByRole('textbox', { name: 'New task…' });
    typeText(input, 'Draft spec');
    fireEvent.blur(input);

    await waitFor(() =>
      expect(mockApiCreateTask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Draft spec', collectionId: 'test-collection-id' })),
    );
    expect(input).toBeEmptyDOMElement();
  });

  it('loads the collection named in the URL', async () => {
    renderPage();

    expect(await screen.findByText('Test Collection')).toBeInTheDocument();
    expect(mockFetchCollectionView).toHaveBeenCalledWith('test-collection-id', { includeCompleted: false });
  });

  it('deletes both tasks and section when confirmed in section delete modal', async () => {
    mockFetchCollectionView.mockResolvedValue({
      ...collectionViewData,
      tasks: [{ ...collectionViewData.tasks[0], sectionId: 'section-1', depth: 0 }],
      sections: [{
        id: 'section-1',
        name: 'Work',
        collectionId: 'test-collection-id',
        orderValue: 0,
      }],
    });
    mockApiDeleteTask.mockResolvedValue(undefined);
    mockApiDeleteSection.mockResolvedValue(undefined);
    renderPage();

    fireEvent.doubleClick(await screen.findByText('Work'));
    const input = screen.getByDisplayValue('Work');
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    fireEvent.click(await screen.findByRole('button', { name: 'Delete section and tasks' }));

    await waitFor(() => expect(mockApiDeleteTask).toHaveBeenCalledWith('task-1'));
    await waitFor(() => expect(mockApiDeleteSection).toHaveBeenCalledWith('section-1'));
  });

  it('restores a completed task when toggle fails under hideCompletedTasks', async () => {
    mockFetchPreferences.mockResolvedValue({ ...defaultPreferences, hideCompletedTasks: true });
    let fail!: (reason: Error) => void;
    mockApiToggleTask.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Toggle Task 1' }));
    await waitFor(() => expect(screen.queryByText('Task 1')).not.toBeInTheDocument());

    fail(new Error('network error'));
    expect(await screen.findByText('Task 1')).toBeInTheDocument();
  });
});
