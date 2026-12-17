import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DailyList } from '../DailyList';
import { I18nProvider } from '../../../i18n/I18nContext';
import { PlannerDragProvider } from '../../../contexts/PlannerDragContext';
import type { DailyListProps, DaySection } from '../../../types/daily';

const section = (key: string): DaySection => ({
  key,
  label: key,
  tasks: key < '2026-10-11' ? [{ id: key, title: key, priority: 4, isCompleted: false, orderValue: 0, type: 'task' } as DaySection['tasks'][number]] : [],
});

function renderList(overrides: Partial<DailyListProps>) {
  const props: DailyListProps = {
    pastSections: [],
    futureSections: [],
    currentSections: [],
    todayKey: '2026-10-11',
    isPreview: false,
    todaySectionRef: { current: null },
    inputRef: { current: null },
    input: '',
    onInputChange: vi.fn(),
    onAddToday: vi.fn(),
    onAddTodayKeyDown: vi.fn(),
    futureInputs: {},
    onFutureInputChange: vi.fn(),
    onAddFuture: vi.fn(),
    onTaskToggle: vi.fn(),
    taskListProps: {} as DailyListProps['taskListProps'],
    ...overrides,
  };
  return render(<I18nProvider><PlannerDragProvider><DailyList {...props} /></PlannerDragProvider></I18nProvider>);
}

describe('DailyList', () => {
  it('shows today first, then upcoming days soonest first, then one Migrate group for past days', () => {
    const { container } = renderList({
      futureSections: [section('2026-10-12'), section('2026-10-13')],
      currentSections: [section('2026-10-11'), section('2026-10-10'), section('2026-09-26')],
    });
    const order = Array.from(container.querySelectorAll('[data-day-date]')).map((el) => el.getAttribute('data-day-date'));
    expect(order).toEqual(['2026-10-11', '2026-10-12', '2026-10-13', 'migrate']);
  });

  it('uses each overdue row’s due day for task menu actions in Migrate', () => {
    const overdue = section('2026-10-10');
    const task = { ...overdue.tasks[0]!, dueDate: overdue.key, collectionId: 'c1' };
    const onRightClick = vi.fn();
    const { container } = renderList({
      currentSections: [{ ...overdue, tasks: [task] }],
      taskListProps: { onRightClick },
    });
    fireEvent.contextMenu(container.querySelector('[data-task-id="2026-10-10"]')!);

    expect(onRightClick).toHaveBeenCalledWith(task.id, expect.anything(), [task], {
      kind: 'day', dueDate: overdue.key,
    }, false);
  });

  it('shows only incomplete tasks in Migrate while keeping completed tasks in other days', () => {
    const completed = { id: 'completed', title: 'Completed task', priority: 4, isCompleted: true, orderValue: 1, type: 'task' } as DaySection['tasks'][number];
    const { container } = renderList({
      currentSections: [
        { ...section('2026-10-11'), tasks: [completed] },
        { ...section('2026-10-10'), tasks: [...section('2026-10-10').tasks, completed] },
      ],
    });

    expect(container.querySelector('[data-day-date="migrate"]')).toHaveTextContent('2026-10-10');
    expect(container.querySelector('[data-day-date="migrate"]')).not.toHaveTextContent('Completed task');
    expect(container.querySelector('[data-day-date="2026-10-11"]')).toHaveTextContent('Completed task');
  });

  it('lists the earlier days of the week before today, empty ones included, oldest first', () => {
    const { container } = renderList({
      pastSections: [section('2026-10-09'), section('2026-10-10')],
      futureSections: [section('2026-10-12')],
      currentSections: [section('2026-10-11'), section('2026-10-10'), section('2026-10-09'), section('2026-09-26')],
    });
    const order = Array.from(container.querySelectorAll('[data-day-date]')).map((el) => el.getAttribute('data-day-date'));
    expect(order).toEqual(['2026-10-09', '2026-10-10', '2026-10-11', '2026-10-12', 'migrate']);
  });

  it('keeps tasks of a shown past day out of Migrate and lets each past day take a task', () => {
    const { container } = renderList({
      pastSections: [section('2026-10-10')],
      currentSections: [section('2026-10-11'), section('2026-10-10'), section('2026-09-26')],
    });
    expect(container.querySelector('[data-day-date="2026-10-10"]')).toHaveTextContent('2026-10-10');
    expect(container.querySelector('[data-day-date="migrate"]')).not.toHaveTextContent('2026-10-10');
    expect(container.querySelector('[data-day-date="migrate"]')).toHaveTextContent('2026-09-26');
    expect(container.querySelector('[data-day-date="2026-10-10"] [contenteditable]')).not.toBeNull();
  });
});
