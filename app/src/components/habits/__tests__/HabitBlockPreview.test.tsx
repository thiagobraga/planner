import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { HabitBlockPreview } from '../HabitBlockPreview';

describe('HabitBlockPreview', () => {
  it('renders a habit name without a count when nothing is carried', () => {
    render(<HabitBlockPreview name="Drink water" count={0} kind="habit" />);

    expect(screen.getByText('Drink water')).toBeInTheDocument();
    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument();
  });

  it.each(['habit', 'habit-group'] as const)('counts what travels with a %s', (kind) => {
    render(<HabitBlockPreview name="Morning" count={3} kind={kind} />);

    expect(screen.getByText('Morning')).toBeInTheDocument();
    expect(screen.getByText('+3')).toBeInTheDocument();
  });
});
