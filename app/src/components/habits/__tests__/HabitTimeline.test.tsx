import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { HabitTimeline } from '../HabitTimeline';
import type { HabitSections } from '../../../utils/habitTree';
import { useDebugStore } from '../../../stores/debugStore';

vi.mock('@dnd-kit/core', () => ({
  MouseSensor: class {},
  TouchSensor: class {},
  KeyboardSensor: class {},
  useDroppable: () => ({ setNodeRef: vi.fn(), isOver: false }),
  DndContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useDraggable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: vi.fn(),
    isDragging: false,
  }),
  DragOverlay: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@dnd-kit/utilities', () => ({}));

vi.mock('@dnd-kit/sortable', () => ({
  SortableContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: vi.fn(),
    isDragging: false,
  }),
  verticalListSortingStrategy: vi.fn(),
}));

vi.mock('../../../api/client', () => ({
  fetchHabits: vi.fn().mockResolvedValue([]),
  fetchHabitGroups: vi.fn().mockResolvedValue([]),
  fetchPreferences: vi.fn().mockResolvedValue({
    userId: 'test',
    timeZone: 'UTC',
    weekStart: 'sunday',
    theme: 'light',
    notificationsEnabled: false,
    font: 'lora',
    showDots: true,
    background: 'beige',
    smallCaps: false,
    hideCompletedTasks: false,
    showNotes: true,
  }),
}));

vi.mock('../../../hooks/useSync', () => ({
  useSync: () => vi.fn(),
}));

/** The node the timeline hands to the drag overlay, captured as it publishes. */
let overlayNode: React.ReactNode = null;

vi.mock('../../../contexts/usePlannerDrag', () => ({
  usePlannerDrag: () => ({
    indentSteps: 0,
    overId: null,
    setOverlayNode: (node: React.ReactNode) => {
      overlayNode = node;
    },
  }),
}));

vi.mock('../../ui/ContextMenu', () => ({
  ContextMenu: ({ items }: { items: { type: string; label?: string; onClick?: () => void }[] }) => (
    <div data-testid="context-menu">
      {items
        .filter((item) => item.type === 'item')
        .map((item) => (
          <button key={item.label} type="button" onClick={item.onClick}>
            {item.label}
          </button>
        ))}
    </div>
  ),
}));

vi.mock('../../ui/InlineNameInput', () => ({
  InlineNameInput: () => null,
}));

import { I18nProvider } from '../../../i18n/I18nContext';

function createWrapper() {
  window.localStorage.setItem('planner_locale', 'en');
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <I18nProvider>{children}</I18nProvider>
      </QueryClientProvider>
    );
  };
}

const defaultProps = {
  sections: { ungrouped: [], groups: [] } as HabitSections,
  today: new Date(2026, 6, 18),
  weekStart: 'sunday' as const,
  weekAnchor: new Date(2026, 6, 18),
  onToggleDay: vi.fn(),
  onStartEdit: vi.fn(),
  onCommitEdit: vi.fn(),
  onCancelEdit: vi.fn(),
  onAddHabit: vi.fn(),
  onAddGroup: vi.fn(),
  onToggleGroupIcon: vi.fn(),
  onDelete: vi.fn(),
  onArchive: vi.fn(),
  onToggleCollapse: vi.fn(),
  collapsed: new Set<string>(),
};

describe('HabitTimeline', () => {
  it('renders without crashing with empty data', () => {
    render(<HabitTimeline {...defaultProps} />, { wrapper: createWrapper() });
  });

  it('renders the new section button when there are no groups', () => {
    render(<HabitTimeline {...defaultProps} />, { wrapper: createWrapper() });
    const button = screen.getByRole('button', { name: /New section/i });
    expect(button).toBeInTheDocument();
    expect(button).toHaveClass('opacity-0');
    expect(button).toHaveClass('hover:opacity-100');
  });

  it.each([
    [291, '120px'],
    [354, '168px'],
    [1000, '264px'],
  ])('sizes the name column on the 24px grid so the whole week fits in %ipx', async (timelineWidth, labelWidth) => {
    const originalResizeObserver = window.ResizeObserver;
    class MockResizeObserver {
      constructor(private readonly callback: ResizeObserverCallback) {}

      observe(target: Element) {
        const width = target.classList.contains('habit-timeline') ? timelineWidth : 0;
        this.callback(
          [{ contentRect: { width } } as ResizeObserverEntry],
          this as unknown as ResizeObserver,
        );
      }

      disconnect() {}

      unobserve() {}
    }

    Object.defineProperty(window, 'ResizeObserver', {
      configurable: true,
      value: MockResizeObserver,
    });

    try {
      const { container } = render(<HabitTimeline {...defaultProps} />, { wrapper: createWrapper() });
      await waitFor(() => {
        expect(container.querySelector('.habit-timeline-labels')).toHaveStyle({ width: labelWidth });
      });
    } finally {
      Object.defineProperty(window, 'ResizeObserver', {
        configurable: true,
        value: originalResizeObserver,
      });
    }
  });

  it('renders exactly 7 day columns for the current week', () => {
    const { container } = render(<HabitTimeline {...defaultProps} />, { wrapper: createWrapper() });
    expect(container.querySelectorAll('.habit-timeline-header-day')).toHaveLength(7);
  });

  it('starts the week on the configured weekStart day', () => {
    const anchor = new Date(2026, 6, 18); // Saturday, Jul 18 2026
    const letters = (container: HTMLElement) =>
      [...container.querySelectorAll('.habit-timeline-header-day-letter')].map((node) => node.textContent);
    const numbers = (container: HTMLElement) =>
      [...container.querySelectorAll('.habit-timeline-header-day-number')].map((node) => node.textContent);

    const { container, rerender } = render(
      <HabitTimeline {...defaultProps} weekAnchor={anchor} weekStart="sunday" />,
      { wrapper: createWrapper() },
    );
    expect(letters(container)).toEqual(['S', 'M', 'T', 'W', 'T', 'F', 'S']);
    expect(numbers(container)).toEqual(['12', '13', '14', '15', '16', '17', '18']);

    rerender(<HabitTimeline {...defaultProps} weekAnchor={anchor} weekStart="monday" />);
    expect(letters(container)).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
    expect(numbers(container)).toEqual(['13', '14', '15', '16', '17', '18', '19']);
  });

  it('shows the whole week without day paging or a week selector of its own', () => {
    render(<HabitTimeline {...defaultProps} />, { wrapper: createWrapper() });

    expect(screen.queryByRole('button', { name: 'Previous days' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next days' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Previous week' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument();
  });

  it('does not dim the days after today', () => {
    const sections: HabitSections = {
      ungrouped: [{ id: 'water', name: 'Water', parentId: null, groupId: null, orderValue: 0, completions: new Set<string>(), children: [] }],
      groups: [],
    };
    // Wednesday Jul 15, so Thu-Sat are still ahead.
    const { container } = render(
      <HabitTimeline {...defaultProps} sections={sections} today={new Date(2026, 6, 15)} weekAnchor={new Date(2026, 6, 15)} />,
      { wrapper: createWrapper() },
    );

    expect(container.querySelectorAll('.habit-timeline-header-day')).toHaveLength(7);
    const futureButtons = container.querySelectorAll<HTMLButtonElement>('.habit-timeline-day-future');
    expect(futureButtons).toHaveLength(3);
    for (const button of futureButtons) {
      expect(button).toBeDisabled();
      expect(button.querySelector('.habit-dot-empty')).toBeInTheDocument();
    }
    expect(container.querySelectorAll('.opacity-40')).toHaveLength(0);
  });

  it('hides the group icon while keeping its name visible', () => {
    const sections: HabitSections = {
      ungrouped: [],
      groups: [
        {
          group: { id: 'morning', name: 'Morning routine', icon: '☀️', orderValue: 0 },
          habits: [],
        },
      ],
    };

    render(<HabitTimeline {...defaultProps} sections={sections} />, { wrapper: createWrapper() });

    expect(screen.queryByText('☀️')).not.toBeInTheDocument();
    expect(screen.getByText('Morning routine')).toBeInTheDocument();
  });

  it('offers Remove icon immediately after Rename for a group with an icon', () => {
    const onToggleGroupIcon = vi.fn();
    const sections: HabitSections = {
      ungrouped: [],
      groups: [
        {
          group: { id: 'morning', name: 'Morning routine', icon: '☀️', orderValue: 0 },
          habits: [],
        },
      ],
    };

    render(
      <HabitTimeline
        {...defaultProps}
        sections={sections}
        onToggleGroupIcon={onToggleGroupIcon}
      />,
      { wrapper: createWrapper() },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Options for Morning routine' }));
    expect(
      Array.from(screen.getByTestId('context-menu').querySelectorAll('button')).map(
        (button) => button.textContent,
      ),
    ).toEqual(['Rename', 'Remove icon', 'Archive group', 'Delete group']);
    fireEvent.click(screen.getByRole('button', { name: 'Remove icon' }));
    expect(onToggleGroupIcon).toHaveBeenCalledWith('morning');
  });

  it('offers Add icon for a group without an icon', () => {
    const sections: HabitSections = {
      ungrouped: [],
      groups: [
        {
          group: { id: 'morning', name: 'Morning routine', icon: null, orderValue: 0 },
          habits: [],
        },
      ],
    };

    render(<HabitTimeline {...defaultProps} sections={sections} />, { wrapper: createWrapper() });
    fireEvent.click(screen.getByRole('button', { name: 'Options for Morning routine' }));
    expect(screen.getByRole('button', { name: 'Add icon' })).toBeInTheDocument();
  });

  it('lifts a dragged habit as a whole row, carrying its sub-habits', () => {
    const child: HabitSections['ungrouped'][number] = {
      id: 'child',
      name: 'Drink 1L',
      parentId: 'water',
      groupId: null,
      orderValue: 0,
      completions: new Set(['2026-07-17']),
      children: [],
    };
    const sections: HabitSections = {
      ungrouped: [
        {
          id: 'water',
          name: 'Drink water',
          parentId: null,
          groupId: null,
          orderValue: 0,
          completions: new Set(['2026-07-17']),
          children: [child],
        },
      ],
      groups: [],
    };

    render(
      <HabitTimeline {...defaultProps} sections={sections} activeDragId="water" />,
      { wrapper: createWrapper() },
    );

    // The overlay is published as a node rather than a title, so the thing under
    // the pointer is the row itself - name, marks and the sub-habit it carries.
    const { container } = render(<>{overlayNode}</>, { wrapper: createWrapper() });
    expect(container.querySelector('.habit-timeline-block-preview')).toBeInTheDocument();
    expect(screen.getAllByText('Drink water').length).toBeGreaterThan(0);
    expect(container.textContent).toContain('Drink 1L');
    expect(container.querySelectorAll('.habit-timeline-day-cell').length).toBeGreaterThan(0);
  });

  it('exposes a drag handle on habit rows and group headers', () => {
    const water: HabitSections['ungrouped'][number] = {
      id: 'water',
      name: 'Drink water',
      parentId: null,
      groupId: null,
      orderValue: 0,
      completions: new Set(),
      children: [],
    };
    const sections: HabitSections = {
      ungrouped: [water],
      groups: [
        {
          group: { id: 'morning', name: 'Morning', icon: null, orderValue: 0 },
          habits: [],
        },
      ],
    };

    const { container } = render(
      <HabitTimeline {...defaultProps} sections={sections} />,
      { wrapper: createWrapper() },
    );

    // The keyboard sensor only picks up from inside a [data-drag-handle], so
    // without these the rows are draggable by pointer only.
    expect(container.querySelectorAll('[data-drag-handle]').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByLabelText('Reorder Drink water')).toBeInTheDocument();
    expect(screen.getByLabelText('Reorder Morning')).toBeInTheDocument();
  });

  it('aligns habit and group names with the new habit label without showing group icons', () => {
    const sections: HabitSections = {
      ungrouped: [{
        id: 'water', name: 'Drink water', parentId: null, groupId: null,
        orderValue: 0, completions: new Set(), children: [],
      }],
      groups: [{
        group: { id: 'morning', name: 'Morning', icon: '☀️', orderValue: 0 },
        habits: [],
      }],
    };

    const { container } = render(
      <HabitTimeline {...defaultProps} sections={sections} />,
      { wrapper: createWrapper() },
    );

    const habit = container.querySelector('.habit-timeline-row-label');
    const addHabit = container.querySelector('.habit-timeline-add-habit');
    const group = container.querySelector('.habit-timeline-group-header');
    expect(habit?.querySelector('.habit-timeline-row-name')?.previousElementSibling).toHaveAttribute('data-drag-handle');
    expect(addHabit?.querySelector('span:last-child')?.previousElementSibling).toHaveClass('shrink-0');
    expect(group?.querySelector('.habit-timeline-group-name')?.previousElementSibling).toHaveAttribute('data-drag-handle');
    expect(group?.querySelector('.habit-group-icon')).not.toBeInTheDocument();
  });

  it('renders a visible option button affordance for habits', () => {
    const sections: HabitSections = {
      ungrouped: [
        {
          id: 'water',
          name: 'Drink water',
          parentId: null,
          groupId: null,
          orderValue: 0,
          completions: new Set(),
          children: [],
        },
      ],
      groups: [],
    };

    render(
      <HabitTimeline {...defaultProps} sections={sections} />,
      { wrapper: createWrapper() },
    );

    const button = screen.getByLabelText('Options for Drink water');
    expect(button).toBeInTheDocument();
    // The button is transparent until the row is hovered or it takes focus, so
    // the class is what carries that reveal.
    expect(button).toHaveClass('habit-timeline-row-options');
  });
});

describe('HabitTimeline - debug mode', () => {
  const sections: HabitSections = {
    ungrouped: [{
      id: 'water-0000-0000', name: 'Drink water', parentId: null, groupId: null,
      orderValue: 2, createdAt: '2026-10-01T12:00:00.000Z', completions: new Set(), children: [],
    }],
    groups: [],
  };

  beforeEach(() => useDebugStore.setState({ enabled: false }));

  it('hides the debug card by default', () => {
    render(<HabitTimeline {...defaultProps} sections={sections} />, { wrapper: createWrapper() });
    expect(screen.queryByTestId('debug-card')).not.toBeInTheDocument();
  });

  it('shows id, order and created date when debug mode is on', () => {
    useDebugStore.setState({ enabled: true });
    render(<HabitTimeline {...defaultProps} sections={sections} />, { wrapper: createWrapper() });
    const card = screen.getByTestId('debug-card');
    expect(card).toHaveTextContent('ID: water-00');
    expect(card).toHaveTextContent('Order: 2');
    expect(card).toHaveTextContent(/Created: 2026-(09-30|10-01)-\d\d-\d\d-\d\d/);
  });

  it('shows level and parent for a sub-habit', () => {
    useDebugStore.setState({ enabled: true });
    const nested: HabitSections = {
      ungrouped: [{
        id: 'root-0000', name: 'Root', parentId: null, groupId: null, orderValue: 1, completions: new Set(),
        children: [{
          id: 'child-0000', name: 'Child', parentId: 'root-0000', groupId: null, orderValue: 2,
          completions: new Set(), children: [],
        }],
      }],
      groups: [],
    };
    render(<HabitTimeline {...defaultProps} sections={nested} />, { wrapper: createWrapper() });
    const cards = screen.getAllByTestId('debug-card');
    expect(cards[0]).toHaveTextContent('Level: 0');
    expect(cards[0]).toHaveTextContent('Parent: -');
    expect(cards[1]).toHaveTextContent('Level: 1');
    expect(cards[1]).toHaveTextContent('Parent: root-000');
  });
});
