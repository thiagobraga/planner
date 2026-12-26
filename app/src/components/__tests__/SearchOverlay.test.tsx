import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SearchOverlay } from '../SearchOverlay';
import type { Task } from '../../types/task';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Test Task',
    description: undefined,
    priority: 0,
    dueDate: undefined,
    recurrenceRule: null,
    isCompleted: false,
    orderValue: 0,
    type: 'task',
    ...overrides,
  };
}

describe('SearchOverlay', () => {
  const onClose = vi.fn();
  const onSelectTask = vi.fn();
  const tasks = [
    makeTask({ id: 't1', title: 'Buy groceries' }),
    makeTask({ id: 't2', title: 'Call mom' }),
    makeTask({ id: 't3', title: 'Write tests' }),
  ];
  const collections = [
    { id: 'c1', name: 'Work' },
    { id: 'c2', name: 'Personal' },
  ];
  const labels = [
    { id: 'l1', name: 'urgent' },
    { id: 'l2', name: 'home' },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing when isOpen is false', () => {
    const { container } = render(
      <SearchOverlay isOpen={false} onClose={onClose} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders modal with search input when open', () => {
    render(<SearchOverlay isOpen={true} onClose={onClose} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search tasks, collections, labels…')).toBeInTheDocument();
  });

  function search(query: string, shown = tasks) {
    render(
      <SearchOverlay
        isOpen={true}
        onClose={onClose}
        onSelectTask={onSelectTask}
        tasks={shown}
        collections={collections}
        labels={labels}
      />
    );
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: query } });
    return input;
  }

  it('waits for two characters before showing results', () => {
    const input = search('g');
    expect(screen.getByText(/Type at least 2 characters/)).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'gr' } });
    expect(screen.getByText('Buy groceries')).toBeInTheDocument();
    expect(screen.queryByText(/Type at least 2 characters/)).not.toBeInTheDocument();
  });

  it('says there are no results, and Enter then does nothing', () => {
    const input = search('zzz');
    expect(screen.getByText(/No results for/)).toHaveTextContent('zzz');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSelectTask).not.toHaveBeenCalled();
  });

  it('searches across tasks, collections, and labels', () => {
    const input = search('or');
    expect(screen.getByText('Work')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'es' } });
    expect(screen.getByText('Write tests')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'urg' } });
    expect(screen.getByText('urgent')).toBeInTheDocument();
  });

  it('ArrowDown and ArrowUp move the result that Enter selects', () => {
    const input = search('plan', ['mon', 'tue', 'wed'].map((day) => makeTask({ id: day, title: `Plan ${day}` })));

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onSelectTask).toHaveBeenCalledWith('tue');
  });

  it('clicking a result selects the task', () => {
    search('buy');
    fireEvent.click(screen.getByText('Buy groceries'));
    expect(onSelectTask).toHaveBeenCalledWith('t1');
  });

  it.each([
    ['Escape', () => fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })],
    ['a click on the overlay', () => fireEvent.click(screen.getByRole('dialog'))],
  ])('closes on %s', (_, dismiss) => {
    render(<SearchOverlay isOpen={true} onClose={onClose} />);
    dismiss();
    expect(onClose).toHaveBeenCalled();
  });
});
