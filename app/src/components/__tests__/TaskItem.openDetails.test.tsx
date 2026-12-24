import { act, fireEvent, screen } from '@testing-library/react';
import { SortableContext } from '@dnd-kit/sortable';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TaskItem } from '../TaskItem';
import { PlannerDragProvider } from '../../contexts/PlannerDragContext';
import { OPEN_DELAY_MS, useTaskDetailStore } from '../../stores/taskDetailStore';
import { useCheckboxStore } from '../../stores/checkboxStore';
import { useTaskSelectionStore } from '../../stores/taskSelectionStore';
import { renderWithProviders } from '../../test/render';
import type { Task } from '../../types/task';

vi.mock('../../utils/detailPrefetch', () => ({ warmTaskDetail: vi.fn() }));

const open = vi.fn();

function renderRow(props: Partial<React.ComponentProps<typeof TaskItem>> = {}) {
  const task: Task = { id: 't1', title: 'Write the thing', priority: 4, isCompleted: false, orderValue: 0, type: 'task', dueDate: '2026-11-20' };
  return renderWithProviders(
    <PlannerDragProvider>
      <SortableContext items={[task.id]}>
        <TaskItem task={task} {...props} />
      </SortableContext>
    </PlannerDragProvider>,
  );
}

const row = () => screen.getByRole('button', { name: /^Write the thing/ });
const settle = () => act(() => { vi.advanceTimersByTime(OPEN_DELAY_MS + 10); });

describe('TaskItem: opening details', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { headers: { 'content-type': 'application/json' } })));
    open.mockClear();
    useTaskDetailStore.setState({ taskId: null, navigator: { open, close: vi.fn() }, origin: null, leaveGuard: null });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    act(() => useCheckboxStore.setState({ enabled: false }));
  });

  it('a single click selects the row and shows the context menu, not details', () => {
    const onRightClick = vi.fn();
    renderRow({ onRightClick });
    fireEvent.click(screen.getByText('Write the thing'), { clientX: 40, clientY: 60 });
    expect(useTaskSelectionStore.getState().selectedTaskIds.has('t1')).toBe(true);
    expect(onRightClick).not.toHaveBeenCalled();
    settle();
    expect(onRightClick).toHaveBeenCalledWith('t1', { x: 40, y: 60 });
    expect(open).not.toHaveBeenCalled();
  });

  it('a double click opens details and never shows the menu', () => {
    const onRightClick = vi.fn();
    const onStartEdit = vi.fn();
    renderRow({ onRightClick, onStartEdit });
    fireEvent.click(row());
    fireEvent.click(row());
    settle();
    expect(open).toHaveBeenCalledWith('t1', false);
    expect(onRightClick).not.toHaveBeenCalled();
    expect(onStartEdit).not.toHaveBeenCalled();
  });

  it('double click opens details even when the browser selected a word', () => {
    renderRow({ onRightClick: vi.fn() });
    const range = document.createRange();
    range.selectNodeContents(screen.getByText('Write the thing'));
    window.getSelection()!.addRange(range);
    fireEvent.click(row());
    fireEvent.click(row());
    expect(open).toHaveBeenCalledWith('t1', false);
    expect(window.getSelection()!.isCollapsed).toBe(true);
  });

  it('switches the open panel to the double-clicked row', () => {
    useTaskDetailStore.setState({ taskId: 'other' });
    renderRow({ onRightClick: vi.fn() });
    fireEvent.click(row());
    fireEvent.click(row());
    expect(open).toHaveBeenCalledWith('t1', true);
  });

  it('does not open on the completion control', () => {
    const onToggle = vi.fn();
    renderRow({ onToggle });
    fireEvent.click(screen.getByRole('button', { name: /complete/i }));
    settle();
    expect(onToggle).toHaveBeenCalledWith('t1');
    expect(open).not.toHaveBeenCalled();
  });

  it('does not open on the square checkbox either', () => {
    useCheckboxStore.setState({ enabled: true });
    const onToggle = vi.fn();
    renderRow({ onToggle });
    fireEvent.click(screen.getByRole('checkbox'));
    settle();
    expect(onToggle).toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it('keeps Ctrl/Cmd-click as multi-select', () => {
    renderRow();
    fireEvent.click(row(), { ctrlKey: true });
    fireEvent.click(row(), { metaKey: true });
    settle();
    expect(open).not.toHaveBeenCalled();
  });

  it('does not open from a right click', () => {
    renderRow({ onRightClick: vi.fn() });
    fireEvent.contextMenu(row());
    settle();
    expect(open).not.toHaveBeenCalled();
  });

  it('opens with o on the focused row and moves focus into the panel', () => {
    const onAddBelow = vi.fn();
    renderRow({ onAddBelow });
    row().focus();
    fireEvent.keyDown(row(), { key: 'o' });
    expect(open).toHaveBeenCalledWith('t1', false);
    expect(useTaskDetailStore.getState().origin).toBe(row());
    fireEvent.keyDown(row(), { key: 'Enter' });
    expect(onAddBelow).toHaveBeenCalledWith('t1');
  });

  it('cancels a pending click open when a row shortcut runs first', () => {
    const onIndent = vi.fn();
    renderRow({ onIndent });
    fireEvent.click(row());
    fireEvent.keyDown(row(), { key: 'Tab' });
    settle();
    expect(onIndent).toHaveBeenCalledWith('t1', 1);
    expect(open).not.toHaveBeenCalled();

    fireEvent.click(row());
    fireEvent.keyDown(row(), { key: ']' });
    settle();
    expect(onIndent).toHaveBeenCalledWith('t1', -1);
    expect(open).not.toHaveBeenCalled();
  });

  it('opens the menu once when a click is followed by a right click', () => {
    const onRightClick = vi.fn();
    renderRow({ onRightClick });
    fireEvent.click(row());
    fireEvent.contextMenu(row());
    settle();
    expect(onRightClick).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
  });

  it('ignores the contextmenu a touch long press raises, so a hold can drag instead', () => {
    const onRightClick = vi.fn();
    renderRow({ onRightClick });
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'pointerType', { value: 'touch' });
    row().dispatchEvent(event);
    settle();
    expect(event.defaultPrevented).toBe(true);
    expect(onRightClick).not.toHaveBeenCalled();
  });

  it('modifier clicks only select, with no menu', () => {
    const onRightClick = vi.fn();
    renderRow({ onRightClick });
    fireEvent.click(row(), { ctrlKey: true });
    settle();
    expect(onRightClick).not.toHaveBeenCalled();
  });
});
