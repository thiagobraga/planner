import { screen, fireEvent } from '@testing-library/react';
import { SortableContext } from '@dnd-kit/sortable';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { TaskItem } from '../TaskItem';
import { NO_DRAG_ATTR } from '../dnd/sensors';
import { PlannerDragProvider } from '../../contexts/PlannerDragContext';
import { renderWithProviders } from '../../test/render';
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
    expect(row().className).toContain('task-item--selected');
  });

  it('focuses a clicked row so Tab indents it', () => {
    const onIndent = vi.fn();
    renderRow({ onIndent });
    fireEvent.click(row());
    expect(row()).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    expect(onIndent).toHaveBeenCalledWith('t1', 1);
  });

  it('uses bracket shortcuts on a focused row', () => {
    const onIndent = vi.fn();
    renderRow({ onIndent });
    row().focus();
    fireEvent.keyDown(row(), { key: '[' });
    fireEvent.keyDown(row(), { key: ']' });
    expect(onIndent.mock.calls).toEqual([['t1', 1], ['t1', -1]]);
  });

  it('uses Shift+Tab to unindent a focused row', () => {
    const onIndent = vi.fn();
    renderRow({ onIndent });
    row().focus();
    fireEvent.keyDown(row(), { key: 'Tab', shiftKey: true });
    expect(onIndent).toHaveBeenCalledWith('t1', -1);
  });

  it('lets Tab leave the completion button without indenting', () => {
    const onIndent = vi.fn();
    renderRow({ onIndent });
    const toggle = screen.getByRole('button', { name: 'Complete: Write the thing' });
    toggle.focus();
    expect(fireEvent.keyDown(toggle, { key: 'Tab' })).toBe(true);
    expect(onIndent).not.toHaveBeenCalled();
  });

  it('does not start inline editing on double-click (that opens details now)', () => {
    const onStartEdit = vi.fn();
    renderRow({ onStartEdit });

    fireEvent.click(row());
    fireEvent.click(row());
    fireEvent.doubleClick(row());

    expect(onStartEdit).not.toHaveBeenCalled();
  });

  it('does not open editing while already editing', () => {
    const onStartEdit = vi.fn();
    renderRow({ onStartEdit, isEditing: true });

    // The row is not exposed as a button while its input is live.
    fireEvent.doubleClick(screen.getByRole('textbox'));

    expect(onStartEdit).not.toHaveBeenCalled();
  });
});

describe('TaskItem: toggle stays isolated', () => {
  it('toggles completion without starting an edit', () => {
    const onToggle = vi.fn();
    const onStartEdit = vi.fn();
    renderRow({ onToggle, onStartEdit });

    const toggle = screen.getByRole('button', { name: 'Complete: Write the thing' });
    fireEvent.click(toggle);
    fireEvent.doubleClick(toggle);

    expect(onToggle).toHaveBeenCalledWith('t1');
    expect(onStartEdit).not.toHaveBeenCalled();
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
  it('marks the toggle as non-draggable so its press is not swallowed', () => {
    renderRow();
    const toggle = screen.getByRole('button', { name: 'Complete: Write the thing' });
    expect(toggle.closest(`[${NO_DRAG_ATTR}]`)).not.toBeNull();
  });

  it('marks the edit input as non-draggable', () => {
    renderRow({ isEditing: true });
    expect(screen.getByRole('textbox').closest(`[${NO_DRAG_ATTR}]`)).not.toBeNull();
  });

  it('edits the title in a contenteditable field, not a form input', () => {
    renderRow({ isEditing: true });
    expect(screen.getByRole('textbox')).toHaveAttribute('contenteditable', 'plaintext-only');
  });

  it('leaves the row itself draggable', () => {
    renderRow();
    expect(row().closest(`[${NO_DRAG_ATTR}]`)).toBeNull();
    expect(row()).toHaveAttribute('aria-roledescription', 'sortable');
  });
});

describe('TaskItem: projected depth', () => {
  it('renders at its stored indent when not dragging', () => {
    renderRow({}, { indent: 2 });
    expect(row().style.paddingLeft).toBe('48px');
  });

  it('renders at the projected depth instead, previewing where it will land', () => {
    renderRow({ projectedDepth: 1 }, { indent: 3 });
    expect(row().style.paddingLeft).toBe('24px');
  });

  it('treats a projected depth of 0 as top level rather than falling back', () => {
    renderRow({ projectedDepth: 0 }, { indent: 4 });
    expect(row().style.paddingLeft).toBe('0px');
  });
});

describe('TaskItem: collection badge', () => {
  it('renders a badge beside the title when one is supplied', () => {
    renderRow({ collectionBadge: <span>music</span> });
    expect(screen.getByText('music')).toBeInTheDocument();
  });

  it('renders no badge when none is supplied', () => {
    const { container } = renderRow();
    expect(container.querySelector('.task-item-collection')).toBeNull();
  });
});
