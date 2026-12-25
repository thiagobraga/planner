import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BoardCard } from '../BoardCard';
import { useTaskDetailStore } from '../../../stores/taskDetailStore';
import { useBoardCardStore } from '../../../stores/boardCardStore';
import { PlannerDragProvider } from '../../../contexts/PlannerDragContext';
import { DateDisplayContext } from '../../../contexts/DateDisplayContext';

vi.mock('../../../utils/detailPrefetch', () => ({ warmTaskDetail: vi.fn() }));

// The checklist cases read an open card; the caret cases start from the closed default.
beforeEach(() => {
  useBoardCardStore.setState({ openIds: new Set(['task-1']) });
});

describe('BoardCard', () => {
  it.each(['numeric', 'text'] as const)('formats date chips using the %s preference', (format) => {
    const { container } = render(
      <DateDisplayContext value={format}>
        <PlannerDragProvider><BoardCard
          task={{ id: 'date-1', title: 'Dated card', priority: 4, collectionId: 'collection-1', isCompleted: false, orderValue: 0, type: 'task', depth: 0, dueDate: '2027-08-14T00:00:00.000Z' }}
          subtasks={[]}
        /></PlannerDragProvider>
      </DateDisplayContext>,
    );
    const chip = container.querySelector('.task-item-due-date');
    expect(chip).toHaveTextContent(format === 'numeric' ? '8/14/27' : 'Aug 14, 2027');
    expect(chip?.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('uses the list chips on the footer: date with time, then tags, also without a date', () => {
    const task = { id: 'tag-1', title: 'Tagged', priority: 4, collectionId: 'collection-1', isCompleted: false, orderValue: 0, type: 'task' as const, depth: 0, labels: [{ id: 'l1', name: 'garden', color: '#3a7d44' }] };
    const { container, rerender } = render(<PlannerDragProvider><BoardCard task={{ ...task, dueDate: '2027-08-14', dueTime: '14:30' }} subtasks={[]} /></PlannerDragProvider>);
    const chips = () => [...container.querySelectorAll('footer.board-card-date .ui-meta-chip')].map((chip) => chip.textContent);
    expect(chips()).toEqual(['8/14/2714:30', '#garden']);
    rerender(<PlannerDragProvider><BoardCard task={task} subtasks={[]} /></PlannerDragProvider>);
    expect(chips()).toEqual(['#garden']);
  });

  it.each([1, 2, 3])('marks priority %i on the card and with the first footer chip', (priority) => {
    const { container } = render(<PlannerDragProvider><BoardCard
      task={{ id: 'p-1', title: 'Urgent', priority, collectionId: 'collection-1', isCompleted: false, orderValue: 0, type: 'task', depth: 0, dueDate: '2027-08-14', labels: [{ id: 'l1', name: 'garden', color: '#3a7d44' }] }}
      subtasks={[]}
    /></PlannerDragProvider>);
    expect(container.querySelector('.board-card')).toHaveAttribute('data-priority', String(priority));
    expect([...container.querySelectorAll('footer .ui-meta-chip')].map((chip) => chip.textContent)).toEqual([`!${priority}`, '8/14/27', '#garden']);
  });

  it('shows the P2 chip in the bright orange, not the darker text shade', () => {
    render(<PlannerDragProvider><BoardCard
      task={{ id: 'p-2', title: 'Soon', priority: 2, collectionId: 'collection-1', isCompleted: false, orderValue: 0, type: 'task', depth: 0 }}
      subtasks={[]}
    /></PlannerDragProvider>);
    expect(screen.getByText('!2').closest('.ui-meta-chip')).toHaveClass('text-priority-2-bright');
  });

  it('leaves cards without a priority unmarked', () => {
    const { container } = render(<PlannerDragProvider><BoardCard
      task={{ id: 'p-4', title: 'Whenever', priority: 4, collectionId: 'collection-1', isCompleted: false, orderValue: 0, type: 'task', depth: 0 }}
      subtasks={[]}
    /></PlannerDragProvider>);
    expect(container.querySelector('.board-card')).not.toHaveAttribute('data-priority');
    expect(container.querySelector('footer')).toBeNull();
  });

  it('opens its task menu from the options button and keyboard', () => {
    const onTaskContextMenu = vi.fn();
    render(<PlannerDragProvider><BoardCard
      task={{ id: 'task-1', title: 'Ship board', priority: 1, collectionId: 'collection-1', isCompleted: false, orderValue: 0, type: 'task', depth: 0 }}
      subtasks={[]}
      onTaskContextMenu={onTaskContextMenu}
    /></PlannerDragProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'More options for Ship board' }));
    expect(onTaskContextMenu).toHaveBeenCalledWith('task-1', expect.objectContaining({ x: expect.any(Number), y: expect.any(Number) }));
    fireEvent.keyDown(screen.getByText('Ship board').closest('article')!, { key: 'ContextMenu' });
    expect(onTaskContextMenu).toHaveBeenCalledTimes(2);
  });
  it('renders labels and an interactive subtask checklist', () => {
    const onToggle = vi.fn();
    render(
      <PlannerDragProvider>
        <BoardCard
        task={{
          id: 'task-1', title: 'Ship board', priority: 1, collectionId: 'collection-1',
          isCompleted: false, orderValue: 0, type: 'task', depth: 0,
          labels: [{ id: 'label-1', name: 'feature', color: '#7dbfb2' }],
        }}
        subtasks={[
          { id: 'child-1', title: 'Write tests', priority: 4, collectionId: 'collection-1', parentTaskId: 'task-1', isCompleted: true, orderValue: 0, type: 'task', depth: 0 },
          { id: 'child-2', title: 'Run browser', priority: 4, collectionId: 'collection-1', parentTaskId: 'task-1', isCompleted: false, orderValue: 1, type: 'task', depth: 0 },
        ]}
          onToggle={onToggle}
        />
      </PlannerDragProvider>,
    );

    expect(screen.getByText('feature')).toBeInTheDocument();
    expect(screen.getByText('Write tests')).toBeInTheDocument();
    expect(screen.getByText('Run browser')).toBeInTheDocument();
    fireEvent.click(screen.getAllByLabelText('Complete task')[0]);
    expect(onToggle).toHaveBeenCalledWith('task-1', true);
  });
});

describe('BoardCard progress', () => {
  const sub = (id: string, patch: Record<string, unknown> = {}) =>
    ({ id, title: id, priority: 4, collectionId: 'collection-1', parentTaskId: 'task-1', isCompleted: false, orderValue: 0, type: 'task', ...patch }) as never;
  const renderCard = (subtasks: never[]) => render(
    <PlannerDragProvider>
      <BoardCard
        task={{ id: 'task-1', title: 'Ship board', priority: 1, collectionId: 'collection-1', isCompleted: false, orderValue: 0, type: 'task', depth: 0 }}
        subtasks={subtasks}
      />
    </PlannerDragProvider>,
  );

  it('shows a bar and "N of M" counting only direct tasks, not notes', () => {
    renderCard([sub('a', { isCompleted: true }), sub('b'), sub('c'), sub('n', { type: 'note' })]);
    expect(screen.getByText('1 of 3')).toBeInTheDocument();
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '1');
    expect(bar).toHaveAttribute('aria-valuemax', '3');
  });

  it('shows no progress without actionable subtasks', () => {
    renderCard([sub('n', { type: 'note' })]);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});

describe('BoardCard subtask caret', () => {
  const sub = (id: string, title: string, patch: Record<string, unknown> = {}) =>
    ({ id, title, priority: 4, collectionId: 'collection-1', parentTaskId: 'task-1', isCompleted: false, orderValue: 0, type: 'task', ...patch }) as never;
  const parent = {
    id: 'task-1', title: 'Ship board', description: 'Cut the release notes', priority: 1, collectionId: 'collection-1',
    isCompleted: false, orderValue: 0, type: 'task', labels: [{ id: 'label-1', name: 'feature', color: '#7dbfb2' }],
    progress: { done: 0, total: 2 },
  } as never;
  const renderCard = (props: Record<string, unknown> = {}) => render(
    <PlannerDragProvider>
      <BoardCard
        task={parent}
        subtasks={[sub('a', 'Write tests', { isCompleted: true }), sub('b', 'Run browser')]}
        progress={{ done: 1, total: 2 }}
        {...props}
      />
    </PlannerDragProvider>,
  );
  const caret = () => screen.getByRole('button', { name: /subtasks of Ship board/ });

  beforeEach(() => {
    useBoardCardStore.setState({ openIds: new Set() });
  });

  it('starts closed with the title, labels, description and progress, but no subtasks', () => {
    renderCard();
    expect(caret()).toHaveAttribute('aria-expanded', 'false');
    expect(caret()).toHaveAccessibleName('Expand subtasks of Ship board');
    expect(screen.getByRole('heading', { name: 'Ship board' })).toBeInTheDocument();
    expect(screen.getByText('feature')).toBeInTheDocument();
    expect(screen.getByText('Cut the release notes')).toBeInTheDocument();
    expect(screen.getByText('1 of 2')).toBeInTheDocument();
    expect(screen.queryByText('Write tests')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Reopen task')).not.toBeInTheDocument();
  });

  it('keeps the live count after a check, over the older API count of the same leaves', () => {
    renderCard({ progress: { done: 2, total: 2 } });
    expect(screen.getByText('2 of 2')).toBeInTheDocument();
  });

  it('shows the API count when the board lacks some of the leaves', () => {
    renderCard({ task: { ...(parent as object), progress: { done: 3, total: 5 } } });
    expect(screen.getByText('3 of 5')).toBeInTheDocument();
  });

  it('shows the API count without a caret when no subtask is loaded', () => {
    renderCard({ subtasks: [], progress: { done: 0, total: 0 }, task: { ...(parent as object), progress: { done: 3, total: 4 } } });
    expect(screen.getByText('3 of 4')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /subtasks of/ })).not.toBeInTheDocument();
  });

  it('opens and closes the subtask list it controls', () => {
    renderCard();
    fireEvent.click(caret());
    expect(caret()).toHaveAttribute('aria-expanded', 'true');
    expect(caret()).toHaveAccessibleName('Collapse subtasks of Ship board');
    const list = document.getElementById(caret().getAttribute('aria-controls') ?? '');
    expect(list).toContainElement(screen.getByText('Write tests'));
    expect(list).toContainElement(screen.getByText('Run browser'));
    expect(screen.getByText('1 of 2')).toBeInTheDocument();

    fireEvent.click(caret());
    expect(caret()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Write tests')).not.toBeInTheDocument();
  });

  it('stays open when the card mounts again, as after a drag to another column', () => {
    const { unmount } = renderCard();
    fireEvent.click(caret());
    unmount();
    renderCard();
    expect(caret()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Write tests')).toBeInTheDocument();
  });

  it('has no caret without subtasks', () => {
    renderCard({ subtasks: [], progress: undefined, task: { id: 'task-2', title: 'Ship board', priority: 1, collectionId: 'collection-1', isCompleted: false, orderValue: 0, type: 'task' } });
    expect(screen.queryByRole('button', { name: /subtasks of/ })).not.toBeInTheDocument();
  });
});

describe('BoardCard compact parent', () => {
  const sub = (id: string, patch: Record<string, unknown> = {}) =>
    ({ id, title: id, priority: 4, collectionId: 'collection-1', parentTaskId: 'task-1', isCompleted: false, orderValue: 0, type: 'task', ...patch }) as never;
  const kids = (n: number) => Array.from({ length: n }, (_, i) => sub(`kid-${i + 1}`));
  const parent = { id: 'task-1', title: 'Ship board', priority: 1, collectionId: 'collection-1', isCompleted: false, orderValue: 0, type: 'task' } as never;
  const renderCard = (props: Record<string, unknown>) => render(
    <PlannerDragProvider><BoardCard task={parent} subtasks={[]} {...props} /></PlannerDragProvider>,
  );

  beforeEach(() => {
    useTaskDetailStore.setState({ taskId: null, navigator: { open: vi.fn(), close: vi.fn() }, mode: 'full' });
  });

  it('previews at most five direct subtasks and offers Show all N above that', () => {
    renderCard({ subtasks: kids(6) });
    expect(screen.getAllByLabelText('Complete task')).toHaveLength(6);
    expect(screen.queryByText('kid-6')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show all 6 subtasks' })).toBeInTheDocument();
  });

  it('shows no overflow button with exactly five subtasks', () => {
    renderCard({ subtasks: kids(5) });
    expect(screen.queryByRole('button', { name: /Show all/ })).not.toBeInTheDocument();
  });

  it('opens the panel on Only tasks from Show all without opening the parent twice', () => {
    renderCard({ subtasks: kids(7) });
    fireEvent.click(screen.getByRole('button', { name: 'Show all 7 subtasks' }));
    expect(useTaskDetailStore.getState().mode).toBe('tasks');
    expect(useTaskDetailStore.getState().navigator?.open).toHaveBeenCalledTimes(1);
    expect(useTaskDetailStore.getState().navigator?.open).toHaveBeenCalledWith('task-1', false);
  });

  it('uses the progress it is given, so hidden and deeper tasks still count', () => {
    renderCard({ subtasks: kids(6), progress: { done: 3, total: 7 } });
    expect(screen.getByText('3 of 7')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '7');
  });

  it('marks a child that has its own subtasks with their count', () => {
    renderCard({ subtasks: [sub('kid-1'), sub('kid-2')], childCounts: new Map([['kid-2', 2]]) });
    expect(screen.getByText('2', { selector: '.board-card-checklist-meta' })).toBeInTheDocument();
  });

  it('marks the card whose details are open', () => {
    useTaskDetailStore.setState({ taskId: 'task-1' });
    const { container } = renderCard({});
    expect(container.querySelector('.board-card')).toHaveClass('is-selected');
  });
});
