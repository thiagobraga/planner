import { render, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PlannerDragProvider } from '../../contexts/PlannerDragContext';
import { useHabitDrag } from '../useHabitDrag';
import { UNGROUPED_CONTAINER } from '../../utils/habitProjection';
import { apiMoveHabit, apiMoveHabitGroup } from '../../api/client';
import type { ApiHabit, ApiHabitGroup } from '../../types/api';
import type { DragEndEvent, DragMoveEvent, DragOverEvent, DragStartEvent } from '@dnd-kit/core';
import type { HabitDragData, HabitGroupDragData, HabitSectionDropData } from '../../types/drag';

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  apiMoveHabit: vi.fn(),
  apiMoveHabitGroup: vi.fn(),
}));

const moveHabit = vi.mocked(apiMoveHabit);
const moveGroup = vi.mocked(apiMoveHabitGroup);

function habit(overrides: Partial<ApiHabit> & { id: string }): ApiHabit {
  return {
    name: overrides.id,
    parentId: null,
    groupId: null,
    orderValue: 0,
    completions: [],
    ...overrides,
  };
}

interface HarnessProps {
  habits: ApiHabit[];
  groups?: ApiHabitGroup[];
  onHabits?: (next: ApiHabit[]) => void;
  onGroups?: (next: ApiHabitGroup[]) => void;
  onError?: () => void;
}

function Harness({ habits, groups = [], onHabits, onGroups, onError }: HarnessProps) {
  useHabitDrag({
    habits,
    groups,
    setHabits: (next) => onHabits?.(next),
    setGroups: (next) => onGroups?.(next),
    onError,
  });
  return null;
}

function drag(data: HabitDragData | HabitGroupDragData) {
  return { id: 'active', data: { current: data } };
}

function over(data: HabitDragData | HabitSectionDropData) {
  return { id: 'over', data: { current: data } };
}

/**
 * The provider keeps its handler registry private, so tests reach it the same
 * way dnd-kit does: by rendering the hook and calling the registered callback
 * captured at registration time.
 */
interface CapturedHandlers {
  onDragStart?: (e: DragStartEvent) => void;
  onDragMove?: (e: DragMoveEvent) => void;
  onDragOver?: (e: DragOverEvent) => void;
  onDragEnd?: (e: DragEndEvent) => void;
}

let registered: CapturedHandlers | null = null;

vi.mock('../../contexts/usePlannerDrag', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../contexts/usePlannerDrag')>();
  return {
    ...actual,
    usePlannerDragHandlers: (kind: string, handlers: CapturedHandlers) => {
      // Both kinds register the same handler object, so either call captures it.
      registered = handlers ?? registered;
    },
  };
});

async function drop(event: Partial<DragEndEvent>) {
  await act(async () => {
    registered?.onDragEnd?.(event as DragEndEvent);
  });
}

async function start(event: Partial<DragStartEvent>) {
  await act(async () => {
    registered?.onDragStart?.(event as DragStartEvent);
  });
}

async function move(deltaX: number) {
  await act(async () => {
    registered?.onDragMove?.({ delta: { x: deltaX, y: 0 } } as DragMoveEvent);
  });
}

async function hover(event: Partial<DragOverEvent>) {
  await act(async () => {
    registered?.onDragOver?.(event as DragOverEvent);
  });
}

beforeEach(() => {
  registered = null;
  moveHabit.mockReset();
  moveGroup.mockReset();
  moveHabit.mockResolvedValue({ moved: [], reordered: [] });
  moveGroup.mockResolvedValue({ reordered: [] });
});

describe('useHabitDrag: habit moves', () => {
  const habits = [
    habit({ id: 'a', orderValue: 0 }),
    habit({ id: 'b', orderValue: 1000 }),
    habit({ id: 'c', orderValue: 2000 }),
  ];

  function mount(props: Partial<HarnessProps> = {}) {
    const emitted: ApiHabit[][] = [];
    render(
      <PlannerDragProvider>
        <Harness
          habits={habits}
          onHabits={(next) => emitted.push(next)}
          {...props}
        />
      </PlannerDragProvider>,
    );
    return emitted;
  }

  it('reorders a root habit and sends its new sibling position', async () => {
    mount();

    await drop({
      active: drag({ kind: 'habit', habitId: 'c', parentId: null, groupId: null, containerId: UNGROUPED_CONTAINER, childIds: [] }),
      over: over({ kind: 'habit', habitId: 'a', parentId: null, groupId: null, containerId: UNGROUPED_CONTAINER, childIds: [] }),
    } as unknown as DragEndEvent);

    expect(moveHabit).toHaveBeenCalledWith('c', {
      parentId: null,
      groupId: null,
      position: 0,
    });
  });

  it('files a habit into a group when dropped on that section', async () => {
    render(
      <PlannerDragProvider>
        <Harness
          habits={habits}
          groups={[{ id: 'morning', name: 'Morning', orderValue: 0, icon: null }]}
        />
      </PlannerDragProvider>,
    );

    await drop({
      active: drag({ kind: 'habit', habitId: 'a', parentId: null, groupId: null, containerId: UNGROUPED_CONTAINER, childIds: [] }),
      over: over({ kind: 'habit-section', groupId: 'morning' }),
    } as unknown as DragEndEvent);

    expect(moveHabit).toHaveBeenCalledWith('a', {
      parentId: null,
      groupId: 'morning',
      position: 0,
    });
  });

  it('moves a habit back out of a group into the ungrouped list', async () => {
    render(
      <PlannerDragProvider>
        <Harness
          habits={[habit({ id: 'a' }), habit({ id: 'grouped', groupId: 'morning' })]}
          groups={[{ id: 'morning', name: 'Morning', orderValue: 0, icon: null }]}
        />
      </PlannerDragProvider>,
    );

    await drop({
      active: drag({
        kind: 'habit',
        habitId: 'grouped',
        parentId: null,
        groupId: 'morning',
        containerId: 'morning',
        childIds: [],
      }),
      over: over({ kind: 'habit-section', groupId: null }),
    } as unknown as DragEndEvent);

    expect(moveHabit).toHaveBeenCalledWith('grouped', {
      parentId: null,
      groupId: null,
      position: 1,
    });
  });

  it('refuses to nest a habit that has sub-habits', async () => {
    render(
      <PlannerDragProvider>
        <Harness
          habits={[habit({ id: 'target' }), habit({ id: 'parent' }), habit({ id: 'kid', parentId: 'parent' })]}
        />
      </PlannerDragProvider>,
    );

    await drop({
      active: drag({
        kind: 'habit',
        habitId: 'parent',
        parentId: null,
        groupId: null,
        containerId: UNGROUPED_CONTAINER,
        childIds: ['kid'],
      }),
      over: over({ kind: 'habit', habitId: 'target', parentId: null, groupId: null, containerId: UNGROUPED_CONTAINER, childIds: [] }),
    } as unknown as DragEndEvent);

    // It still moves - as a root. What it must never do is take a parent.
    expect(moveHabit).toHaveBeenCalledWith('parent', expect.objectContaining({ parentId: null }));
  });

  it('does nothing when the drag is released outside any target', async () => {
    mount();

    await drop({
      active: drag({ kind: 'habit', habitId: 'a', parentId: null, groupId: null, containerId: UNGROUPED_CONTAINER, childIds: [] }),
      over: null,
    } as unknown as DragEndEvent);

    expect(moveHabit).not.toHaveBeenCalled();
  });

  it('restores the pre-drag list and reports failure when the move is rejected', async () => {
    moveHabit.mockRejectedValue(new Error('nope'));
    const onError = vi.fn();
    const emitted: ApiHabit[][] = [];

    render(
      <PlannerDragProvider>
        <Harness
          habits={habits}
          onHabits={(next) => emitted.push(next)}
          onError={onError}
        />
      </PlannerDragProvider>,
    );

    await drop({
      active: drag({ kind: 'habit', habitId: 'c', parentId: null, groupId: null, containerId: UNGROUPED_CONTAINER, childIds: [] }),
      over: over({ kind: 'habit', habitId: 'a', parentId: null, groupId: null, containerId: UNGROUPED_CONTAINER, childIds: [] }),
    } as unknown as DragEndEvent);

    await waitFor(() => expect(onError).toHaveBeenCalled());
    expect(emitted.at(-1)).toEqual(habits);
  });
});

describe('useHabitDrag: nesting intent', () => {
  const habits = [
    habit({ id: 'a', orderValue: 0 }),
    habit({ id: 'b', orderValue: 1000 }),
    habit({ id: 'c', orderValue: 2000 }),
  ];

  function habitRow(id: string) {
    return {
      id,
      data: {
        current: { kind: 'habit', habitId: id, parentId: null, groupId: null, containerId: UNGROUPED_CONTAINER, childIds: [] },
      },
    };
  }

  it('rebases sideways drift on each new row instead of accumulating it', async () => {
    render(
      <PlannerDragProvider>
        <Harness habits={habits} />
      </PlannerDragProvider>,
    );

    const active = drag({
      kind: 'habit',
      habitId: 'c',
      parentId: null,
      groupId: null,
      containerId: UNGROUPED_CONTAINER,
      childIds: [],
    });

    await start({ active } as unknown as DragStartEvent);
    // Drift far to the right on the way down the list...
    await hover({ active, over: habitRow('a') } as unknown as DragOverEvent);
    await move(96);
    // ...then settle on a different row without any further sideways movement.
    await hover({ active, over: habitRow('b') } as unknown as DragOverEvent);

    await drop({ active, over: habitRow('b') } as unknown as DragEndEvent);

    // Drift accrued reaching row 'b' is not nesting intent expressed at row 'b'.
    expect(moveHabit).toHaveBeenCalledWith('c', expect.objectContaining({ parentId: null }));
  });

  it('still reads sideways movement made on the target row as nesting', async () => {
    render(
      <PlannerDragProvider>
        <Harness habits={habits} />
      </PlannerDragProvider>,
    );

    const active = drag({
      kind: 'habit',
      habitId: 'c',
      parentId: null,
      groupId: null,
      containerId: UNGROUPED_CONTAINER,
      childIds: [],
    });

    await start({ active } as unknown as DragStartEvent);
    await hover({ active, over: habitRow('b') } as unknown as DragOverEvent);
    await move(96);

    await drop({ active, over: habitRow('b') } as unknown as DragEndEvent);

    expect(moveHabit).toHaveBeenCalledWith('c', expect.objectContaining({ parentId: 'a' }));
  });
});

describe('useHabitDrag: unsaved rows', () => {
  it('refuses to move a habit that has no server id yet', async () => {
    const emitted: ApiHabit[][] = [];
    render(
      <PlannerDragProvider>
        <Harness
          habits={[habit({ id: 'a' }), habit({ id: 'temp-habit-1' })]}
          onHabits={(next) => emitted.push(next)}
        />
      </PlannerDragProvider>,
    );

    await drop({
      active: drag({
        kind: 'habit',
        habitId: 'temp-habit-1',
        parentId: null,
        groupId: null,
        containerId: UNGROUPED_CONTAINER,
        childIds: [],
      }),
      over: over({ kind: 'habit', habitId: 'a', parentId: null, groupId: null, containerId: UNGROUPED_CONTAINER, childIds: [] }),
    } as unknown as DragEndEvent);

    expect(moveHabit).not.toHaveBeenCalled();
    expect(emitted).toEqual([]);
  });

  it('refuses to move a group that has no server id yet', async () => {
    const emitted: ApiHabitGroup[][] = [];
    render(
      <PlannerDragProvider>
        <Harness
          habits={[]}
          groups={[
            { id: 'g1', name: 'One', orderValue: 0, icon: null },
            { id: 'temp-2', name: 'New', orderValue: 1000, icon: null },
          ]}
          onGroups={(next) => emitted.push(next)}
        />
      </PlannerDragProvider>,
    );

    await drop({
      active: drag({ kind: 'habit-group', groupId: 'temp-2' }),
      over: over({ kind: 'habit-group', groupId: 'g1' } as unknown as HabitSectionDropData),
    } as unknown as DragEndEvent);

    expect(moveGroup).not.toHaveBeenCalled();
    expect(emitted).toEqual([]);
  });
});

describe('useHabitDrag: group moves', () => {
  const groups: ApiHabitGroup[] = [
    { id: 'g1', name: 'One', orderValue: 0, icon: null },
    { id: 'g2', name: 'Two', orderValue: 1000, icon: null },
    { id: 'g3', name: 'Three', orderValue: 2000, icon: null },
  ];

  it('reorders a group to the requested position', async () => {
    render(
      <PlannerDragProvider>
        <Harness habits={[]} groups={groups} />
      </PlannerDragProvider>,
    );

    await drop({
      active: drag({ kind: 'habit-group', groupId: 'g3' }),
      over: over({ kind: 'habit-group', groupId: 'g1' } as unknown as HabitSectionDropData),
    } as unknown as DragEndEvent);

    expect(moveGroup).toHaveBeenCalledWith('g3', { position: 0 });
  });

  it('renumbers groups optimistically with gap-based order values', async () => {
    const emitted: ApiHabitGroup[][] = [];
    render(
      <PlannerDragProvider>
        <Harness
          habits={[]}
          groups={groups}
          onGroups={(next) => emitted.push(next)}
        />
      </PlannerDragProvider>,
    );

    await drop({
      active: drag({ kind: 'habit-group', groupId: 'g3' }),
      over: over({ kind: 'habit-group', groupId: 'g1' } as unknown as HabitSectionDropData),
    } as unknown as DragEndEvent);

    expect(emitted[0]?.map((g) => g.id)).toEqual(['g3', 'g1', 'g2']);
    expect(emitted[0]?.map((g) => g.orderValue)).toEqual([0, 1000, 2000]);
  });

  it('ignores a group dropped on itself', async () => {
    render(
      <PlannerDragProvider>
        <Harness habits={[]} groups={groups} />
      </PlannerDragProvider>,
    );

    await drop({
      active: drag({ kind: 'habit-group', groupId: 'g2' }),
      over: over({ kind: 'habit-group', groupId: 'g2' } as unknown as HabitSectionDropData),
    } as unknown as DragEndEvent);

    expect(moveGroup).not.toHaveBeenCalled();
  });
});
