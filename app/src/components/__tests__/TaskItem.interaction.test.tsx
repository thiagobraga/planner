import { screen, fireEvent } from '@testing-library/react';
import { SortableContext } from '@dnd-kit/sortable';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { TaskItem } from '../TaskItem';
import { PlannerDragProvider } from '../../contexts/PlannerDragContext';
import { renderDraggable } from '../../test/componentsDrag';
import { createTestQueryClient, renderWithProviders } from '../../test/render';
import type { Task } from '../../types/task';

vi.mock('../../utils/detailPrefetch', () => ({ warmTaskDetail: vi.fn() }));

function renderRow(props: Partial<React.ComponentProps<typeof TaskItem>> = {}, task: Partial<Task> = {}) {
  const full: Task = {
    id: 't1',
    title: 'Write the thing',
    priority: 4,
    isCompleted: false,
    orderValue: 0,
    type: 'task',
    ...task,
  };
  return renderWithProviders(
    <PlannerDragProvider>
      <SortableContext items={[full.id]}>
        <TaskItem task={full} {...props} />
      </SortableContext>
    </PlannerDragProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { headers: { 'content-type': 'application/json' } })));
});
afterEach(() => vi.unstubAllGlobals());

const row = () => screen.getByRole('button', { name: 'Write the thing' });

describe('TaskItem: click selection', () => {
  it('includes visible collection and label text in the accessible name', () => {
    renderRow({ collectionBadge: <span>Household</span> }, {
      labels: [{ id: 'label-1', name: 'finance', color: '#44443d' }],
    });
    expect(screen.getByRole('button', { name: /Write the thing Household finance/ })).toBeInTheDocument();
  });

  it('selects task row on single click', () => {
    const onStartEdit = vi.fn();
    renderRow({ onStartEdit });

    fireEvent.click(row());

    expect(onStartEdit).not.toHaveBeenCalled();
    expect(row()).toHaveAttribute('aria-pressed', 'true');
    expect(row()).not.toHaveAttribute('aria-selected');
  });

  it('focuses a clicked row so Tab indents it', () => {
    const onIndent = vi.fn();
    renderRow({ onIndent });
    fireEvent.click(row());
    expect(row()).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    expect(onIndent).toHaveBeenCalledWith('t1', 1);
  });

  it('indents and unindents a focused row with brackets and Shift+Tab', () => {
    const onIndent = vi.fn();
    renderRow({ onIndent });
    row().focus();
    fireEvent.keyDown(row(), { key: '[' });
    fireEvent.keyDown(row(), { key: ']' });
    fireEvent.keyDown(row(), { key: 'Tab', shiftKey: true });
    expect(onIndent.mock.calls).toEqual([['t1', 1], ['t1', -1], ['t1', -1]]);
  });

  it('lets Tab leave the completion button without indenting', () => {
    const onIndent = vi.fn();
    renderRow({ onIndent });
    const toggle = screen.getByRole('button', { name: 'Complete: Write the thing' });
    toggle.focus();
    expect(fireEvent.keyDown(toggle, { key: 'Tab' })).toBe(true);
    expect(onIndent).not.toHaveBeenCalled();
  });
});

describe('TaskItem: edit keyboard behavior', () => {
  it('leaves arrow keys to the input without committing the row', () => {
    const onEditCommit = vi.fn();
    renderRow({ isEditing: true, onEditCommit });

    const input = screen.getByRole('textbox');
    expect(fireEvent.keyDown(input, { key: 'ArrowUp' })).toBe(true);
    expect(fireEvent.keyDown(input, { key: 'ArrowDown' })).toBe(true);
    expect(onEditCommit).not.toHaveBeenCalled();
  });

  it('keeps brackets as text while editing the title', () => {
    const onIndent = vi.fn();
    renderRow({ isEditing: true, onIndent });
    const input = screen.getByRole('textbox');
    expect(fireEvent.keyDown(input, { key: '[' })).toBe(true);
    expect(fireEvent.keyDown(input, { key: ']' })).toBe(true);
    expect(onIndent).not.toHaveBeenCalled();
  });
});

describe('TaskItem: drag surfaces', () => {
  const sortableRow = (isEditing: boolean) => (
    <SortableContext items={['t1']}>
      <TaskItem task={{ id: 't1', title: 'Write the thing', priority: 4, isCompleted: false, orderValue: 0, type: 'task' }} isEditing={isEditing} />
    </SortableContext>
  );

  it('drags by the row, never by its completion toggle', () => {
    const drags = renderDraggable(sortableRow(false));
    expect(row()).toHaveAttribute('aria-roledescription', 'sortable');
    expect(drags(screen.getByRole('button', { name: 'Complete: Write the thing' }))).toBe(false);
    expect(drags(screen.getByText('Write the thing'))).toBe(true);
  });

  it('never drags from the title being edited', () => {
    const drags = renderDraggable(<QueryClientProvider client={createTestQueryClient()}>{sortableRow(true)}</QueryClientProvider>);
    expect(drags(screen.getByRole('textbox'))).toBe(false);
  });

  it('edits the title in a contenteditable field, not a form input', () => {
    renderRow({ isEditing: true });
    expect(screen.getByRole('textbox')).toHaveAttribute('contenteditable', 'plaintext-only');
  });
});

describe('TaskItem: projected depth', () => {
  it.each([
    ['its stored indent when not dragging', 2, undefined, '48px'],
    ['the projected depth while dragging', 3, 1, '24px'],
    ['the top level for a projected depth of 0', 4, 0, '0px'],
  ])('renders at %s', (_, indent, projectedDepth, padding) => {
    renderRow({ projectedDepth }, { indent });
    expect(row().style.paddingLeft).toBe(padding);
  });
});
