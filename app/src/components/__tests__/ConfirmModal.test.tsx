import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ConfirmModal } from '../ConfirmModal';

describe('ConfirmModal', () => {
  it('does not render when isOpen is false', () => {
    const { container } = render(
      <ConfirmModal
        isOpen={false}
        title="Test Title"
        message="Test Message"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it.each([
    ['Confirm Action', 1, 0],
    ['Cancel Action', 0, 1],
  ])('runs the matching handler on "%s"', (button, confirms, cancels) => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmModal
        isOpen={true}
        title="Delete Custom"
        message="Are you sure you want to proceed?"
        confirmLabel="Confirm Action"
        cancelLabel="Cancel Action"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    expect(screen.getByText('Delete Custom')).toBeInTheDocument();
    expect(screen.getByText('Are you sure you want to proceed?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: button }));
    expect(onConfirm).toHaveBeenCalledTimes(confirms);
    expect(onCancel).toHaveBeenCalledTimes(cancels);
  });

  it('calls onCancel when Escape key is pressed', () => {
    const onCancel = vi.fn();

    render(
      <ConfirmModal
        isOpen={true}
        title="Confirm"
        message="Proceed?"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
