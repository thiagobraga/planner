import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ButtonGroup } from '../ButtonGroup';

describe('ButtonGroup', () => {
  describe('mode="single"', () => {
    const items = [
      { value: 'list' as const, label: 'List' },
      { value: 'kanban' as const, label: 'Kanban' },
    ];

    it('marks only the active item as pressed', () => {
      render(<ButtonGroup mode="single" value="list" onChange={vi.fn()} items={items} />);
      expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'Kanban' })).toHaveAttribute('aria-pressed', 'false');
    });

    it('calls onChange with the clicked value', () => {
      const onChange = vi.fn();
      render(<ButtonGroup mode="single" value="list" onChange={onChange} items={items} />);
      fireEvent.click(screen.getByRole('button', { name: 'Kanban' }));
      expect(onChange).toHaveBeenCalledExactlyOnceWith('kanban');
    });
  });

  describe('disabled', () => {
    const items = [
      { value: 'a' as const, label: 'A' },
      { value: 'b' as const, label: 'B', disabled: true },
    ];

    it('does not fire onChange when the whole group is disabled', () => {
      const onChange = vi.fn();
      render(<ButtonGroup mode="single" value="a" onChange={onChange} items={items} disabled />);
      fireEvent.click(screen.getByRole('button', { name: 'A' }));
      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'A' })).toBeDisabled();
    });

    it('does not fire onChange for an individually disabled item', () => {
      const onChange = vi.fn();
      render(<ButtonGroup mode="single" value="a" onChange={onChange} items={items} />);
      fireEvent.click(screen.getByRole('button', { name: 'B' }));
      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'B' })).toBeDisabled();
    });
  });

  describe('labels and icons', () => {
    it('hides text for an icon item unless showLabel is set, but keeps the accessible name', () => {
      render(
        <ButtonGroup
          mode="single"
          value="timeline"
          onChange={vi.fn()}
          items={[
            { value: 'timeline' as const, label: 'Timeline view', icon: <span data-testid="icon-t" /> },
            {
              value: 'calendar' as const,
              label: 'Calendar view',
              icon: <span data-testid="icon-c" />,
              showLabel: true,
            },
          ]}
        />,
      );
      expect(screen.queryByText('Timeline view')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Timeline view' })).toBeInTheDocument();
      expect(screen.getByText('Calendar view')).toBeInTheDocument();
    });
  });

  it('applies an aria-label to the group container', () => {
    render(
      <ButtonGroup
        mode="single"
        value="a"
        onChange={vi.fn()}
        items={[{ value: 'a' as const, label: 'A' }]}
        aria-label="View mode"
      />,
    );
    expect(screen.getByRole('group', { name: 'View mode' })).toBeInTheDocument();
  });
});
