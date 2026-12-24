import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { DailyWeekBoard } from '../DailyWeekBoard';
import { I18nProvider } from '../../../i18n/I18nContext';
import { PlannerDragProvider } from '../../../contexts/PlannerDragContext';
import { fieldValue } from '../../../test/customFields';
import type { Task } from '../../../types/task';

const rect = (left: number, width: number) => ({ left, width, right: left + width, top: 0, bottom: 0, height: 0, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;

describe('DailyWeekBoard', () => {
  afterEach(() => vi.restoreAllMocks());

  it('scrolls the board so the today column sits at the left edge on load', () => {
    const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.dataset.testid === 'daily-week-board') return rect(0, 400);
      if (this.dataset.today === 'true') return rect(900, 220);
      return rect(0, 0);
    });

    render(
      <I18nProvider>
        <PlannerDragProvider>
          <DailyWeekBoard
            tasks={[]}
            from="2026-09-27"
            to="2026-10-03"
            todayKey="2026-10-02"
            dateFormat="MMM DD ddd"
            onToggle={vi.fn()}
            onCreate={vi.fn()}
            presentation="kanban"
          />
        </PlannerDragProvider>
      </I18nProvider>,
    );

    // 900 (column left) - 0 (board left)
    expect(screen.getByTestId('daily-week-board').scrollLeft).toBe(900);
    spy.mockRestore();
  });

  // Daily loads only dated tasks, so the card's undated subtasks are counted by the API alone.
  it('shows the description, custom fields and API progress of a card whose subtasks Daily does not load', () => {
    const plan = {
      id: 'plan', title: 'Plan launch', description: 'Book the venue', priority: 4, isCompleted: false, orderValue: 0,
      collectionId: 'c', dueDate: '2026-10-02', type: 'task', progress: { done: 3, total: 4 }, fields: [fieldValue()],
    } as Task;
    render(
      <I18nProvider>
        <PlannerDragProvider>
          <DailyWeekBoard
            tasks={[plan]}
            from="2026-09-27"
            to="2026-10-03"
            todayKey="2026-10-02"
            dateFormat="MMM DD ddd"
            onToggle={vi.fn()}
            onCreate={vi.fn()}
            presentation="kanban"
          />
        </PlannerDragProvider>
      </I18nProvider>,
    );

    expect(screen.getByText('Book the venue')).toBeInTheDocument();
    expect(screen.getByText('3 of 4')).toBeInTheDocument();
    expect(screen.getByText('649')).toBeInTheDocument();
  });
});
