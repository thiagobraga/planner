import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { TaskBlockPreview } from '../TaskBlockPreview';
import type { Task } from '../../types/task';

function makeTask(overrides: Partial<Task> & { id: string; title: string }): Task {
  return {
    description: '',
    priority: 4,
    isCompleted: false,
    orderValue: 0,
    type: 'task',
    ...overrides,
  };
}

describe('TaskBlockPreview', () => {
  it('renders nothing when rows is empty', () => {
    const { container } = render(<TaskBlockPreview rows={[]} />);
    expect(container.innerHTML).toBe('');
  });

  it('renders every row, striking completed ones and marking notes', () => {
    render(
      <TaskBlockPreview
        rows={[
          { task: makeTask({ id: '1', title: 'Parent task' }), depth: 0 },
          { task: makeTask({ id: '2', title: 'Done task', isCompleted: true }), depth: 1 },
          { task: makeTask({ id: '3', title: 'A note', type: 'note' }), depth: 1 },
        ]}
      />,
    );

    expect(screen.getByText('Parent task')).not.toHaveClass('line-through');
    expect(screen.getByText('Done task')).toHaveClass('line-through');
    expect(screen.getByText('A note')).toBeInTheDocument();
    expect(screen.getByText('-')).toBeInTheDocument();
  });
});
