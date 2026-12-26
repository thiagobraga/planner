import { fireEvent, render } from '@testing-library/react';
import { DndContext, useSensor, useSensors } from '@dnd-kit/core';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { PlannerMouseSensor, PRESS_ACTIVATION } from '../components/dnd/sensors';
import { PlannerDragProvider } from '../contexts/PlannerDragContext';

function Sensed({ children, onDragStart }: { children: ReactNode; onDragStart: () => void }) {
  const sensors = useSensors(useSensor(PlannerMouseSensor, { activationConstraint: PRESS_ACTIVATION }));
  return <DndContext sensors={sensors} onDragStart={onDragStart}>{children}</DndContext>;
}

/** Renders under the app's mouse sensor; `drags` says whether a press on the target picks something up. */
export function renderDraggable(element: ReactNode) {
  const onDragStart = vi.fn();
  render(
    <PlannerDragProvider>
      <Sensed onDragStart={onDragStart}>{element}</Sensed>
    </PlannerDragProvider>,
  );
  return function drags(target: Element) {
    onDragStart.mockClear();
    fireEvent.mouseDown(target, { button: 0, clientX: 0, clientY: 0 });
    fireEvent.mouseMove(document, { clientX: 40, clientY: 0 });
    fireEvent.mouseUp(document);
    return onDragStart.mock.calls.length > 0;
  };
}
