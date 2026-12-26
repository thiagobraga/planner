import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Checkbox } from '../ui/Checkbox';
import { ContextMenu } from '../ui/ContextMenu';
import { CustomSelect } from '../ui/CustomSelect';
import { Select } from '../ui/Select';
import { StatusPill } from '../ui/StatusPill';

describe('Checkbox', () => {
  it('reflects checked and disabled, and reports a click', () => {
    const onChange = vi.fn();
    render(
      <>
        <Checkbox label="Off" onChange={onChange} />
        <Checkbox label="On" checked readOnly />
        <Checkbox label="Locked" disabled />
      </>,
    );
    const off = screen.getByRole('checkbox', { name: 'Off' });
    expect(off).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'On' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Locked' })).toBeDisabled();
    fireEvent.click(off);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('ContextMenu', () => {
  it('portals into the app shell, so it inherits its font and theme', () => {
    const { container, rerender } = render(<div className="app-shell" />);

    rerender(
      <div className="app-shell font-playpen">
        <ContextMenu position={{ x: 0, y: 0 }} onClose={vi.fn()} items={[{ type: 'item', label: 'Edit' }]} />
      </div>
    );

    expect(container.querySelector('.app-shell')).toContainElement(screen.getByRole('menuitem', { name: 'Edit' }));
  });
});

describe('CustomSelect', () => {
  it('shows the placeholder and options, and reports the chosen one', () => {
    const onChange = vi.fn();
    render(
      <CustomSelect
        alwaysOpen
        placeholder="Choose..."
        options={[
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
        ]}
        onChange={onChange}
      />
    );
    expect(screen.getByText('Choose...')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'A' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'B' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('selects a portal option on pointer down', () => {
    const onChange = vi.fn();
    render(<CustomSelect options={[{ value: 'a', label: 'A' }]} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button'));
    fireEvent.pointerDown(screen.getByRole('option', { name: 'A' }));

    expect(onChange).toHaveBeenCalledWith('a');
  });

  it('closes on outside click in normal mode', () => {
    render(<CustomSelect options={[{ value: 'a', label: 'A' }]} />);

    const trigger = screen.getByRole('button');
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    fireEvent.pointerDown(document.body);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('Select', () => {
  it('shows the selected option and reports a change', () => {
    const onChange = vi.fn();
    render(
      <Select value="b" onChange={onChange}>
        <option value="a">A</option>
        <option value="b">B</option>
      </Select>
    );
    const select = screen.getByRole('combobox');
    expect(select).toHaveValue('b');
    fireEvent.change(select, { target: { value: 'a' } });
    expect(onChange).toHaveBeenCalled();
  });
});

describe('StatusPill', () => {
  it.each([
    ['open', 'Open'],
    ['in_progress', 'In progress'],
    ['done', 'Done'],
    ['blocked', 'Blocked'],
  ] as const)('renders "%s" status as "%s"', (status, expected) => {
    render(<StatusPill status={status} />);
    expect(screen.getByText(expected)).toBeInTheDocument();
  });
});

