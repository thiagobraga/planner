import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { TaskList } from '../TaskList';
import { PlannerDragProvider } from '../../contexts/PlannerDragContext';
import type { Task } from '../../types/task';

/**
 * Pressing a row must not rearrange anything.
 *
 * The list collapses a dragged parent's descendants so the single remaining row
 * can stand in for the whole subtree, but doing that the instant a drag
 * activates made a press-and-hold visibly reflow the list before the pointer
 * had moved at all. The collapse now waits for actual movement.
 */

const tasks: Task[] = [
  { id: 'parent', title: 'Parent', priority: 4, isCompleted: false, orderValue: 0, type: 'task' },
  {
    id: 'child-a',
    title: 'Child A',
    priority: 4,
    isCompleted: false,
    orderValue: 100,
    type: 'task',
    parentTaskId: 'parent',
  },
  {
    id: 'child-b',
    title: 'Child B',
    priority: 4,
    isCompleted: false,
    orderValue: 200,
    type: 'task',
    parentTaskId: 'parent',
  },
];

const renderList = (activeDragId: string | null) =>
  render(
    <PlannerDragProvider>
      <TaskList tasks={tasks} containerId="list" activeDragId={activeDragId} />
    </PlannerDragProvider>,
  );

describe('TaskList: a drag starts in place', () => {
  it('renders every row when nothing is being dragged', () => {
    renderList(null);

    expect(screen.getByText('Parent')).toBeTruthy();
    expect(screen.getByText('Child A')).toBeTruthy();
    expect(screen.getByText('Child B')).toBeTruthy();
  });

  it('collapses and expands only the selected task subtree', () => {
    renderList(null);
    const collapse = screen.getByRole('button', { name: 'Collapse subtasks of Parent' });
    expect(collapse).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByRole('button', { name: 'Collapse subtasks of Child A' })).not.toBeInTheDocument();
    fireEvent.click(collapse);
    expect(screen.getByText('Parent')).toBeVisible();
    expect(screen.queryByText('Child A')).not.toBeInTheDocument();
    expect(screen.queryByText('Child B')).not.toBeInTheDocument();
    const expand = screen.getByRole('button', { name: 'Expand subtasks of Parent' });
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(expand);
    expect(screen.getByText('Child A')).toBeVisible();
    expect(screen.getByText('Child B')).toBeVisible();
  });

  it('keeps descendants in place while the pointer has not moved', () => {
    // A drag is active, but no movement has been reported, so the list must
    // look exactly as it did a moment ago.
    renderList('parent');

    expect(screen.getByText('Parent')).toBeTruthy();
    expect(screen.getByText('Child A')).toBeTruthy();
    expect(screen.getByText('Child B')).toBeTruthy();
  });

  it('shows no landing slot before the drag has moved', () => {
    const { container } = renderList('parent');

    expect(container.querySelectorAll('.task-list-slot').length).toBe(0);
  });

  it('does not tint the list as a drop target', () => {
    // The destination wash was removed: the slot alone marks where a drop goes.
    const { container } = renderList('parent');

    expect(container.querySelectorAll('.task-list--drop-target').length).toBe(0);
  });
});

describe('TaskList: collapsed branches', () => {
  it('expands a collapsed parent when a task is moved under it', () => {
    const other: Task = { id: 'other', title: 'Other', priority: 4, isCompleted: false, orderValue: 300, type: 'task' };
    const list = (rows: Task[]) => (
      <PlannerDragProvider>
        <TaskList tasks={rows} containerId="list" activeDragId={null} />
      </PlannerDragProvider>
    );
    const { rerender } = render(list([...tasks, other]));
    fireEvent.click(screen.getByRole('button', { name: 'Collapse subtasks of Parent' }));

    rerender(list([...tasks, { ...other, parentTaskId: 'child-b' }]));

    expect(screen.getByText('Other')).toBeVisible();
    expect(screen.getByText('Child B')).toBeVisible();
  });
});
