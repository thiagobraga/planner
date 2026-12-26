import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PlannerDragProvider } from '../PlannerDragContext';
import { usePlannerDragHandlers } from '../usePlannerDrag';

type DragHandler = (event?: unknown) => void;

interface DndContextProps {
  children: React.ReactNode;
  onDragStart?: DragHandler;
  onDragEnd?: DragHandler;
  onDragCancel?: DragHandler;
}

const { dndHandlers } = vi.hoisted(() => ({
  dndHandlers: {} as Record<string, DragHandler | undefined>,
}));

vi.mock('@dnd-kit/core', () => ({
  DndContext: ({ children, onDragStart, onDragEnd, onDragCancel }: DndContextProps) => {
    Object.assign(dndHandlers, { onDragStart, onDragEnd, onDragCancel });
    return <>{children}</>;
  },
  DragOverlay: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useSensor: () => null,
  useSensors: () => [],
  MouseSensor: class {},
  TouchSensor: class {},
  KeyboardSensor: class {},
  MeasuringStrategy: { Always: 'always', BeforeDragging: 'before-dragging', WhileDragging: 'while-dragging' },
}));

vi.mock('@dnd-kit/sortable', () => ({
  sortableKeyboardCoordinates: vi.fn(),
}));

vi.mock('../../components/dnd/sensors', () => ({
  PlannerMouseSensor: class {},
  PlannerTouchSensor: class {},
  PlannerKeyboardSensor: class {},
  PRESS_ACTIVATION: { distance: 6 },
  TOUCH_HOLD_ACTIVATION: { delay: 250, tolerance: 8 },
}));

vi.mock('../../components/dnd/collision', () => ({
  plannerCollisionDetection: vi.fn(),
}));

const taskEvent = {
  active: { id: 'task-1', data: { current: { kind: 'task', taskId: 'task-1' } } },
};

function renderHandlers(...handlers: Array<Parameters<typeof usePlannerDragHandlers>>) {
  function Handler({ args }: { args: Parameters<typeof usePlannerDragHandlers> }) {
    usePlannerDragHandlers(...args);
    return null;
  }
  render(<PlannerDragProvider>{handlers.map((args) => <Handler key={args[0]} args={args} />)}</PlannerDragProvider>);
}

describe('PlannerDragContext', () => {
  it('delivers a drag only to the handlers of the dragged kind', () => {
    const task = { onDragStart: vi.fn(), onDragEnd: vi.fn() };
    const collection = { onDragStart: vi.fn(), onDragEnd: vi.fn() };
    renderHandlers(['task', task], ['collection', collection]);

    act(() => dndHandlers.onDragStart!(taskEvent));
    act(() => dndHandlers.onDragEnd!(taskEvent));

    expect(task.onDragStart).toHaveBeenCalledTimes(1);
    expect(task.onDragEnd).toHaveBeenCalledTimes(1);
    expect(collection.onDragStart).not.toHaveBeenCalled();
    expect(collection.onDragEnd).not.toHaveBeenCalled();
  });

  it('ignores disabled handlers', () => {
    const onDragStart = vi.fn();
    renderHandlers(['task', { onDragStart }, { enabled: false }]);

    act(() => dndHandlers.onDragStart!(taskEvent));

    expect(onDragStart).not.toHaveBeenCalled();
  });

  it('tells handlers and screen readers about a cancelled move', () => {
    const onDragCancel = vi.fn();
    renderHandlers(['task', { onDragCancel }]);

    act(() => dndHandlers.onDragStart!(taskEvent));
    act(() => dndHandlers.onDragCancel!());

    expect(onDragCancel).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('Move cancelled.');
  });
});
