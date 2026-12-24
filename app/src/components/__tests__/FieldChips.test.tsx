import { act, fireEvent, render, screen } from '@testing-library/react';
import { DndContext, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext } from '@dnd-kit/sortable';
import type { ComponentProps, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FieldChips } from '../FieldChips';
import { TaskItem } from '../TaskItem';
import { BoardCard } from '../board/BoardCard';
import { PlannerMouseSensor, PRESS_ACTIVATION } from '../dnd/sensors';
import { PlannerDragProvider } from '../../contexts/PlannerDragContext';
import { OPEN_DELAY_MS, useTaskDetailStore } from '../../stores/taskDetailStore';
import { useTaskSelectionStore } from '../../stores/taskSelectionStore';
import { fieldValue } from '../../test/customFields';
import type { ApiTask } from '../../types/api';
import type { Task } from '../../types/task';

vi.mock('../../utils/detailPrefetch', () => ({ warmTaskDetail: vi.fn() }));

const PR_URL = 'https://github.com/org/repo/pull/649';
const linked = fieldValue({ href: PR_URL });

describe('FieldChips', () => {
  it('shows the field name and the value, and links to the page the server resolved', () => {
    render(<FieldChips fields={[linked]} />);
    const link = screen.getByRole('link', { name: 'PR 649' });
    expect(link).toHaveAttribute('href', PR_URL);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('is plain text when the value has no link', () => {
    render(<FieldChips fields={[fieldValue({ name: 'Branch', icon: 'branch', value: 'feat/x' })]} />);
    expect(screen.getByText('feat/x')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it.each(['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,x', '//evil.example', ' https://github.com', '/inbox'])(
    'never renders %s as a link',
    (href) => {
      const { container } = render(<FieldChips fields={[fieldValue({ href })]} />);
      expect(screen.getByText('649')).toBeInTheDocument();
      expect(container.querySelector('a, [href]')).toBeNull();
    },
  );

  it('keeps the full value reachable when the chip shows a shorter one', () => {
    const value = 'https://design.penpot.app/#/workspace/a-very-long-address';
    render(<FieldChips fields={[fieldValue({ name: 'Design', icon: 'design', value, display: 'design.penpot.app', href: value })]} />);
    expect(screen.getByRole('link', { name: 'Design design.penpot.app' })).toHaveAttribute('title', `Design: ${value}`);
  });

  it('still shows a chip whose icon this version does not know', () => {
    render(<FieldChips fields={[{ ...fieldValue(), icon: 'rocket' }]} />);
    expect(screen.getByText('649')).toBeInTheDocument();
  });
});

const task: Task = { id: 't1', title: 'Write the thing', priority: 4, isCompleted: false, orderValue: 0, type: 'task', fields: [linked] };
const card: ApiTask = { id: 'card-1', title: 'Ship board', priority: 4, collectionId: 'c', isCompleted: false, orderValue: 0, depth: 0, type: 'task', fields: [linked] };

function Row(props: Partial<ComponentProps<typeof TaskItem>>) {
  return <SortableContext items={[task.id]}><TaskItem task={task} {...props} /></SortableContext>;
}

describe('field chips in task rows and cards', () => {
  const open = vi.fn();
  const settle = () => act(() => { vi.advanceTimersByTime(OPEN_DELAY_MS + 10); });
  const prLink = () => screen.getByRole('link', { name: 'PR 649' });

  beforeEach(() => {
    vi.useFakeTimers();
    open.mockClear();
    useTaskSelectionStore.getState().clearSelection();
    useTaskDetailStore.setState({ taskId: null, navigator: { open, close: vi.fn() }, origin: null, leaveGuard: null });
  });

  afterEach(() => vi.useRealTimers());

  it.each<[string, (menu: () => void) => ReactNode]>([
    ['row', (menu) => <Row onRightClick={menu} />],
    ['card', (menu) => <BoardCard task={card} subtasks={[]} onTaskContextMenu={menu} />],
  ])('a click on a %s chip follows the link and leaves the task alone', (_place, element) => {
    const onMenu = vi.fn();
    render(<PlannerDragProvider>{element(onMenu)}</PlannerDragProvider>);
    // fireEvent returns false when a handler prevented the browser from following the link.
    expect(fireEvent.click(prLink())).toBe(true);
    expect(fireEvent.click(prLink())).toBe(true);
    expect(fireEvent.click(prLink(), { ctrlKey: true })).toBe(true);
    settle();
    expect(open).not.toHaveBeenCalled();
    expect(onMenu).not.toHaveBeenCalled();
    expect(useTaskSelectionStore.getState().selectedTaskIds.size).toBe(0);
  });

  it('Enter on a focused chip follows the link without adding a row or opening the task', () => {
    const onAddBelow = vi.fn();
    const onListKeyDown = vi.fn();
    render(<PlannerDragProvider><div onKeyDown={onListKeyDown}><Row onAddBelow={onAddBelow} /></div></PlannerDragProvider>);
    prLink().focus();
    expect(fireEvent.keyDown(prLink(), { key: 'Enter' })).toBe(true);
    settle();
    expect(onListKeyDown).not.toHaveBeenCalled();
    expect(onAddBelow).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it('keeps the keyboard shortcuts of a focused row with chips', () => {
    const onAddBelow = vi.fn();
    render(<PlannerDragProvider><Row onAddBelow={onAddBelow} /></PlannerDragProvider>);
    const row = screen.getByRole('button', { name: /^Write the thing/ });
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(onAddBelow).toHaveBeenCalledWith('t1');
    fireEvent.keyDown(row, { key: 'o' });
    expect(open).toHaveBeenCalledWith('t1', false);
  });

  it('dragging from a linked chip never picks up the card, dragging from its title does', () => {
    const onDragStart = vi.fn();
    function Board() {
      const sensors = useSensors(useSensor(PlannerMouseSensor, { activationConstraint: PRESS_ACTIVATION }));
      return <DndContext sensors={sensors} onDragStart={onDragStart}><BoardCard task={card} subtasks={[]} /></DndContext>;
    }
    render(<Board />);
    const pressAndMove = (target: HTMLElement) => {
      fireEvent.mouseDown(target, { button: 0, clientX: 0, clientY: 0 });
      fireEvent.mouseMove(document, { clientX: 40, clientY: 0 });
      fireEvent.mouseUp(document);
    };
    pressAndMove(prLink());
    expect(onDragStart).not.toHaveBeenCalled();
    pressAndMove(screen.getByText('Ship board'));
    expect(onDragStart).toHaveBeenCalledTimes(1);
  });
});
