import { act, screen, fireEvent } from '@testing-library/react';
import { SortableContext } from '@dnd-kit/sortable';
import { getCaret, setCaret } from '../../utils/editableText';
import { typeText } from '../../test/editableText';
import { renderWithProviders } from '../../test/render';
import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { TaskItem } from '../TaskItem';
import { CollectionChip } from '../ui/Chip';
import { PlannerDragProvider } from '../../contexts/PlannerDragContext';
import { useDebugStore } from '../../stores/debugStore';
import type { Task } from '../../types/task';

function renderTaskItem(task: Task, props: Partial<React.ComponentProps<typeof TaskItem>> = {}) {
  return renderWithProviders(
    <PlannerDragProvider>
      <SortableContext items={[task.id]}>
        <TaskItem task={task} isEditing {...props} />
      </SortableContext>
    </PlannerDragProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { headers: { 'content-type': 'application/json' } })));
});
afterEach(() => vi.unstubAllGlobals());

const baseTask: Task = {
  id: 't1',
  title: '',
  priority: 4,
  isCompleted: false,
  orderValue: 0,
  type: 'task',
};

describe('TaskItem - inline editing', () => {
  const titled = { ...baseTask, title: 'Buy milk' };
  const renamed = { title: 'Buy oat milk', labelIds: [], newTagNames: [] };

  it('starts with the title and the caret at its end', () => {
    renderTaskItem(titled);
    const input = screen.getByRole('textbox');

    expect(input).toHaveTextContent('Buy milk');
    expect(input).toHaveFocus();
    expect(getCaret(input)).toEqual({ start: 8, end: 8 });
  });

  it('commits the edited title when the field loses focus', () => {
    const onEditCommit = vi.fn();
    renderTaskItem(titled, { onEditCommit });
    const input = screen.getByRole('textbox');

    typeText(input, 'Buy oat milk');
    fireEvent.blur(input);

    expect(onEditCommit).toHaveBeenCalledWith('t1', renamed);
  });

  it('commits once and opens a row below on Enter', () => {
    const onEditCommit = vi.fn();
    const onAddBelow = vi.fn();
    renderTaskItem(titled, { onEditCommit, onAddBelow });
    const input = screen.getByRole('textbox');

    typeText(input, 'Buy oat milk');
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.blur(input);

    expect(onEditCommit).toHaveBeenCalledTimes(1);
    expect(onEditCommit).toHaveBeenCalledWith('t1', renamed);
    expect(onAddBelow).toHaveBeenCalledWith('t1');
  });

  it('cancels on Escape without committing on the blur that follows', () => {
    const onEditCommit = vi.fn();
    const onEditCancel = vi.fn();
    renderTaskItem(titled, { onEditCommit, onEditCancel });
    const input = screen.getByRole('textbox');

    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.blur(input);

    expect(onEditCancel).toHaveBeenCalledWith('t1');
    expect(onEditCommit).not.toHaveBeenCalled();
  });

  it('deletes the row on Backspace once the title is empty', () => {
    const onDelete = vi.fn();
    renderTaskItem(titled, { onDelete });
    const input = screen.getByRole('textbox');

    typeText(input, '');
    fireEvent.keyDown(input, { key: 'Backspace' });

    expect(onDelete).toHaveBeenCalledWith('t1');
  });

  it('saves what is typed after a delete was declined', () => {
    const onEditCommit = vi.fn();
    renderTaskItem(titled, { onEditCommit, onDelete: vi.fn() });
    const input = screen.getByRole('textbox');

    typeText(input, '');
    fireEvent.keyDown(input, { key: 'Backspace' });
    typeText(input, 'Buy oat milk');
    fireEvent.blur(input);

    expect(onEditCommit).toHaveBeenCalledWith('t1', renamed);
  });

  it('forgets a failed edit on Escape', async () => {
    renderTaskItem(titled, { onEditCommit: () => Promise.reject(new Error('offline')) });
    const input = screen.getByRole('textbox');

    typeText(input, 'Buy oat milk');
    await act(async () => fireEvent.blur(input));
    expect(screen.getByRole('alert')).toHaveTextContent('Buy oat milk');

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('TaskItem - task/note conversion', () => {
  it.each([
    ['task', '-', 'note'],
    ['task', '(', 'event'],
    ['note', '[', 'task'],
    ['note', ']', 'task'],
    ['note', '*', 'task'],
    ['event', ']', 'task'],
  ] as const)('turns an empty %s row on "%s" into a %s without committing', (type, key, to) => {
    const onConvertType = vi.fn();
    const onEditCommit = vi.fn();
    renderTaskItem({ ...baseTask, type }, { onConvertType, onEditCommit });

    fireEvent.keyDown(screen.getByRole('textbox'), { key });

    expect(onConvertType).toHaveBeenCalledWith('t1', to);
    expect(onEditCommit).not.toHaveBeenCalled();
  });

  it.each([
    ['task', 'Buy milk', '-'],
    ['note', '', '-'],
    ['event', '', '('],
  ] as const)('does not convert a %s row titled "%s" on "%s"', (type, title, key) => {
    const onConvertType = vi.fn();
    renderTaskItem({ ...baseTask, type, title }, { onConvertType });

    fireEvent.keyDown(screen.getByRole('textbox'), { key });

    expect(onConvertType).not.toHaveBeenCalled();
  });

  it.each([
    ['task', '-Buy milk', 'note', 'Buy milk'],
    ['note', '[Buy milk', 'task', 'Buy milk'],
    ['note', ']Buy milk', 'task', 'Buy milk'],
    ['note', '*Buy milk', 'task', 'Buy milk'],
    ['task', '(Team standup', 'event', 'Team standup'],
  ] as const)('converts a %s row when space follows the marker of "%s"', (type, title, to, rest) => {
    const onConvertType = vi.fn();
    renderTaskItem({ ...baseTask, type, title }, { onConvertType });

    const input = screen.getByRole('textbox');
    setCaret(input, 1, 1);
    fireEvent.keyDown(input, { key: ' ' });

    expect(onConvertType).toHaveBeenCalledWith('t1', to);
    expect(input).toHaveTextContent(rest);
  });

  it.each([
    ['the marker is not at the start', 'task', 'Buy - milk', 5, 5],
    ['the row already has that type', 'note', '-Buy milk', 1, 1],
    ['part of the line is selected', 'task', '-Buy milk', 1, 4],
  ] as const)('leaves the text alone on space when %s', (_, type, title, start, end) => {
    const onConvertType = vi.fn();
    renderTaskItem({ ...baseTask, type, title }, { onConvertType });

    const input = screen.getByRole('textbox');
    setCaret(input, start, end);
    fireEvent.keyDown(input, { key: ' ' });

    expect(onConvertType).not.toHaveBeenCalled();
    expect(input).toHaveTextContent(title);
  });

  it('renders a plain non-interactive dash bullet for notes, no checkbox', () => {
    renderTaskItem({ ...baseTask, type: 'note', title: 'A note' }, { isEditing: false });

    expect(screen.queryByRole('button', { name: /complete|reopen/i })).not.toBeInTheDocument();
    expect(screen.getByText('-')).toBeInTheDocument();
  });

  it('dims past note rows the same way completed tasks are dimmed', () => {
    renderTaskItem({ ...baseTask, type: 'note', title: 'Old note' }, { isEditing: false, dimmed: true });

    expect(screen.getByRole('button', { name: 'Old note' })).toHaveClass('opacity-[0.35]');
  });

  it('renders a plain non-interactive circle bullet for events, no checkbox', () => {
    renderTaskItem({ ...baseTask, type: 'event', title: 'Team standup' }, { isEditing: false });

    expect(screen.queryByRole('button', { name: /complete|reopen/i })).not.toBeInTheDocument();
    expect(screen.getByText('○')).toBeInTheDocument();
  });

  describe('mobile onChange fallback', () => {
    it('converts to note when the input value becomes just "-" (no keydown)', () => {
      const onConvertType = vi.fn();
      renderTaskItem(baseTask, { onConvertType });

      const input = screen.getByRole('textbox');
      typeText(input, '-');

      expect(onConvertType).toHaveBeenCalledWith('t1', 'note');
      expect(input).toBeEmptyDOMElement();
    });

    it('converts to event and strips a leading "( " typed via a virtual keyboard', () => {
      const onConvertType = vi.fn();
      renderTaskItem(baseTask, { onConvertType });

      const input = screen.getByRole('textbox');
      typeText(input, '( Team standup');

      expect(onConvertType).toHaveBeenCalledWith('t1', 'event');
      expect(input).toHaveTextContent('Team standup');
    });

    it('does not convert when the marker is not at the start of the value', () => {
      const onConvertType = vi.fn();
      renderTaskItem(baseTask, { onConvertType });

      const input = screen.getByRole('textbox');
      typeText(input, 'Buy (milk');

      expect(onConvertType).not.toHaveBeenCalled();
      expect(input).toHaveTextContent('Buy (milk');
    });

    it('does not re-convert an already-matching type', () => {
      const onConvertType = vi.fn();
      renderTaskItem({ ...baseTask, type: 'event' }, { onConvertType });

      const input = screen.getByRole('textbox');
      typeText(input, '( still an event');

      expect(onConvertType).not.toHaveBeenCalled();
      expect(input).toHaveTextContent('( still an event');
    });
  });
});

describe('TaskItem - time, deadline, priority, order and uniform chips', () => {
  const timed: Task = { ...baseTask, title: 'Write report', dueDate: '2026-08-14' };

  it('shows the time window when start and end are known', () => {
    renderTaskItem({ ...timed, dueTime: '14:30', endTime: '16:00', durationMinutes: 90 }, { isEditing: false });
    expect(screen.getByText('14:30-16:00')).toBeInTheDocument();
  });

  it('keeps the time visible when the date is hidden', () => {
    const { container } = renderTaskItem({ ...timed, dueTime: '09:00' }, { isEditing: false, hideDueDate: true });
    expect(container.querySelector('.task-item-due-date')).toBeNull();
    expect(screen.getByText('09:00')).toBeInTheDocument();
  });

  it('shows a duration segment when no start time is set', () => {
    const { container } = renderTaskItem({ ...timed, durationMinutes: 90 }, { isEditing: false });
    expect(container.querySelector('.task-item-duration')).toHaveTextContent('1h 30m');
  });

  it('shows the deadline with its time', () => {
    const { container } = renderTaskItem(
      { ...timed, deadlineDate: '2026-08-20', deadlineTime: '18:00' },
      { isEditing: false },
    );
    expect(container.querySelector('.task-item-deadline')).toHaveTextContent('18:00');
  });

  it('shows a priority chip for priorities 1 to 3 and omits it for priority 4', () => {
    const { container, rerender } = renderTaskItem({ ...timed, priority: 1 }, { isEditing: false });
    const priority = container.querySelector('.task-item-priority');
    expect(priority).toHaveTextContent('!1');

    rerender(
      <PlannerDragProvider>
        <SortableContext items={[timed.id]}>
          <TaskItem task={{ ...timed, priority: 4 }} isEditing={false} />
        </SortableContext>
      </PlannerDragProvider>,
    );
    expect(container.querySelector('.task-item-priority')).toBeNull();
  });

  it('renders task row items in canonical order: title, date/hour, repeat, deadline, priority, collection, tags', () => {
    const { container } = renderTaskItem(
      {
        ...timed,
        priority: 1,
        dueTime: '17:30',
        recurrenceRule: { type: 'daily', interval: 1 },
        deadlineDate: '2026-08-23',
        deadlineTime: '23:59',
        labels: [{ id: 'l1', name: 'urgent', color: '#c9483b' }],
      },
      {
        isEditing: false,
        collectionBadge: <CollectionChip name="pets" color="#eab308" />,
      },
    );

    expect(container).toHaveTextContent(/Write report.*8\/14.*17:30.*every day.*8\/23 23:59.*!1.*pets.*urgent/);
  });

  it('renders no time chips for a plain task', () => {
    const { container } = renderTaskItem(timed, { isEditing: false });
    expect(container.querySelector('.task-item-time')).toBeNull();
    expect(container.querySelector('.task-item-deadline')).toBeNull();
    expect(container.querySelector('.task-item-duration')).toBeNull();
  });
});

describe('TaskItem - debug mode', () => {
  const task: Task = { ...baseTask, id: 'abcdef12-3456', title: 'Buy milk', orderValue: 5, createdAt: '2026-10-02T09:00:00.000Z' };

  beforeEach(() => useDebugStore.setState({ enabled: false }));

  it('hides the debug card by default', () => {
    renderTaskItem(task, { isEditing: false });
    expect(screen.queryByTestId('debug-card')).not.toBeInTheDocument();
  });

  it('shows the task data when debug mode is on', () => {
    useDebugStore.setState({ enabled: true });
    renderTaskItem({ ...task, parentTaskId: 'parent99-0000', indent: 1 }, { isEditing: false });
    const card = screen.getByTestId('debug-card');
    expect(card).toHaveTextContent('ID: abcdef12');
    expect(card).toHaveTextContent('Order: 5');
    expect(card).toHaveTextContent('Level: 1');
    expect(card).toHaveTextContent('Parent: parent99');
  });
});

describe('TaskItem - a new row', () => {
  beforeEach(() => vi.stubGlobal('fetch', () => new Promise(() => {})));
  afterEach(() => vi.unstubAllGlobals());

  const renderNewRow = (props: Partial<React.ComponentProps<typeof TaskItem>>) => {
    renderWithProviders(
      <PlannerDragProvider>
        <SortableContext items={['temp-1']}>
          <TaskItem task={{ ...baseTask, id: 'temp-1' }} isEditing {...props} />
        </SortableContext>
      </PlannerDragProvider>,
    );
    return screen.getByRole('textbox');
  };

  it('leaves a marker the mobile keyboard typed out of the title', () => {
    const onConvertType = vi.fn();
    const onCreateRow = vi.fn(() => Promise.resolve());
    const input = renderNewRow({ onConvertType, onCreateRow });

    typeText(input, '- buy milk !!');
    expect(input).toHaveTextContent('buy milk !!');
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onConvertType).toHaveBeenCalledWith('temp-1', 'note');
    expect(onCreateRow).toHaveBeenCalledWith('temp-1', expect.objectContaining({ title: 'buy milk', priority: 2 }));
  });

  it('turns a marker before the text into the type of the row', () => {
    const onConvertType = vi.fn();
    const onCreateRow = vi.fn(() => Promise.resolve());
    const input = renderNewRow({ onConvertType, onCreateRow });

    typeText(input, '(dentist tomorrow');
    setCaret(input, 1);
    fireEvent.keyDown(input, { key: ' ' });
    fireEvent.blur(input);

    expect(onConvertType).toHaveBeenCalledWith('temp-1', 'event');
    expect(onCreateRow).toHaveBeenCalledTimes(1);
    expect(onCreateRow).toHaveBeenCalledWith('temp-1', expect.objectContaining({ title: 'dentist', dueDate: expect.any(String) }));
  });

  it('cannot be renamed while it is being saved', () => {
    const onStartEdit = vi.fn();
    renderTaskItem({ ...baseTask, id: 'temp-1', title: 'buy milk' }, { isEditing: false, onStartEdit });
    fireEvent.keyDown(screen.getByText('buy milk').closest('[data-task-id]')!, { key: 'Enter', shiftKey: true });
    expect(onStartEdit).not.toHaveBeenCalled();
  });
});
