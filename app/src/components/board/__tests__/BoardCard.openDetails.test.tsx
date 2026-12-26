import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BoardCard } from '../BoardCard';
import { PlannerDragProvider } from '../../../contexts/PlannerDragContext';
import { OPEN_DELAY_MS, useTaskDetailStore } from '../../../stores/taskDetailStore';
import { useBoardCardStore } from '../../../stores/boardCardStore';

vi.mock('../../../utils/detailPrefetch', () => ({ warmTaskDetail: vi.fn() }));

const open = vi.fn();
const settle = () => act(() => { vi.advanceTimersByTime(OPEN_DELAY_MS + 10); });

function renderCard(onToggle = vi.fn(), onTaskContextMenu = vi.fn()) {
  render(
    <PlannerDragProvider>
      <BoardCard
        task={{ id: 'card-1', title: 'Ship board', priority: 1, collectionId: 'c', isCompleted: false, orderValue: 0, type: 'task', depth: 0 }}
        subtasks={[{ id: 'child-1', title: 'Write tests', priority: 4, collectionId: 'c', parentTaskId: 'card-1', isCompleted: false, orderValue: 0, type: 'task', depth: 0 }]}
        onToggle={onToggle}
        onTaskContextMenu={onTaskContextMenu}
      />
    </PlannerDragProvider>,
  );
  return { onToggle, onTaskContextMenu };
}

describe('BoardCard: opening details', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    open.mockClear();
    useTaskDetailStore.setState({ taskId: null, navigator: { open, openPage: vi.fn(), close: vi.fn() }, origin: null, leaveGuard: null });
    useBoardCardStore.setState({ openIds: new Set(['card-1']) });
  });

  afterEach(() => vi.useRealTimers());

  it('a single click shows the menu and a double click opens the card or the child', () => {
    const { onTaskContextMenu } = renderCard();
    fireEvent.click(screen.getByText('Ship board'), { clientX: 10, clientY: 20 });
    settle();
    expect(onTaskContextMenu).toHaveBeenCalledWith('card-1', { x: 10, y: 20 });
    expect(open).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Ship board'));
    fireEvent.click(screen.getByText('Ship board'));
    expect(open).toHaveBeenLastCalledWith('card-1', false);

    act(() => useTaskDetailStore.setState({ taskId: 'card-1' }));
    fireEvent.click(screen.getByText('Write tests'));
    fireEvent.click(screen.getByText('Write tests'));
    expect(open).toHaveBeenLastCalledWith('child-1', true);
  });

  it('completes without opening from the card and the child checkboxes', () => {
    const { onToggle } = renderCard();
    fireEvent.click(screen.getAllByLabelText('Complete task')[0]);
    fireEvent.click(screen.getAllByLabelText('Complete task')[1]);
    settle();
    expect(onToggle).toHaveBeenCalledWith('card-1', true);
    expect(onToggle).toHaveBeenCalledWith('child-1', true);
    expect(open).not.toHaveBeenCalled();
  });

  it('keeps the menu button and modified clicks from opening', () => {
    const { onTaskContextMenu } = renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'More options for Ship board' }));
    fireEvent.click(screen.getByText('Ship board'), { ctrlKey: true });
    settle();
    expect(onTaskContextMenu).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
  });

  it('toggles the subtasks from the caret without opening details', () => {
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse subtasks of Ship board' }));
    settle();
    expect(screen.queryByText('Write tests')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Expand subtasks of Ship board' }));
    settle();
    expect(screen.getByText('Write tests')).toBeInTheDocument();
    expect(open).not.toHaveBeenCalled();
  });

  it('opens with o on the focused card', () => {
    renderCard();
    const card = screen.getByText('Ship board').closest('article')!;
    fireEvent.keyDown(card, { key: 'o' });
    expect(open).toHaveBeenCalledWith('card-1', false);
  });

  it('cancels a pending click open when the context menu opens', () => {
    const { onTaskContextMenu } = renderCard();
    const card = screen.getByText('Ship board').closest('article')!;
    fireEvent.click(screen.getByText('Ship board'));
    fireEvent.contextMenu(card);
    settle();
    expect(onTaskContextMenu).toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });
});
