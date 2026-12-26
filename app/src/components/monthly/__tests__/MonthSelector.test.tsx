import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../../i18n/I18nContext';
import { MonthSelector } from '../MonthSelector';

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.removeItem('planner_locale');
});

describe('MonthSelector', () => {
  it('marks the current month in Brazilian Portuguese without periods and moves to the next one', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 7, 5));
    window.localStorage.setItem('planner_locale', 'pt-BR');

    render(
      <I18nProvider>
        <MonthSelector year={2026} month={7} onChange={vi.fn()} />
      </I18nProvider>,
    );

    const selectedMonth = screen.getByRole('button', { current: 'date' });
    expect(within(selectedMonth).getByText('AGO')).toBeInTheDocument();
    expect(within(selectedMonth).getByText('2026')).toBeInTheDocument();
    expect(screen.queryByText('AGO.')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));

    expect(screen.getByRole('button', { current: 'date' })).toHaveTextContent('SET');
  });
});
