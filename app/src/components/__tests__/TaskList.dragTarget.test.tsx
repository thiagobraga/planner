import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { TaskList } from '../TaskList';
import { PlannerDragProvider } from '../../contexts/PlannerDragContext';
import type { Task } from '../../types/task';

const tasks: Task[] = [
  { id: 'note-test', title: 'Note test', priority: 4, isCompleted: false, orderValue: 0, type: 'note' },
];

describe('TaskList: the droppable reaches into the gap below the section', () => {
  // `MeasuringStrategy.BeforeDragging` measures droppables once, before a re-render could
  // add a drag-only class. Claimed late, a task dragged up from a later day cannot be
  // dropped after the last row of this one.
  it.each([
    ['a populated', tasks],
    ['an empty', []],
  ])('claims the 24px drop area on %s list before any drag starts', (_, rows) => {
    const { container } = render(
      <PlannerDragProvider>
        <TaskList tasks={rows} containerId="day:wed" dayDate="2026-08-05" />
      </PlannerDragProvider>,
    );

    expect(container.querySelector('.task-list--drag-target')).not.toBeNull();
  });
});
