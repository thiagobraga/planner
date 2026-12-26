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

  it('renders title, message, and button labels', () => {
    render(
      <ConfirmModal
        isOpen={true}
        title="Delete Custom"
        message="Are you sure you want to proceed?"
        confirmLabel="Confirm Action"
        cancelLabel="Cancel Action"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByText('Delete Custom')).toBeInTheDocument();
    expect(screen.getByText('Are you sure you want to proceed?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm Action' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel Action' })).toBeInTheDocument();
  });

  it('shows extra choices between the message and the buttons', () => {
    render(
      <ConfirmModal isOpen={true} title="Confirm" message="Proceed?" onConfirm={vi.fn()} onCancel={vi.fn()}>
        <input type="checkbox" aria-label="Also this" />
      </ConfirmModal>
    );

    const choice = screen.getByRole('checkbox', { name: 'Also this' });
    expect(screen.getByText('Proceed?').compareDocumentPosition(choice)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(choice.compareDocumentPosition(screen.getByRole('button', { name: 'Confirm' }))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('calls onConfirm when confirm button is clicked', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmModal
        isOpen={true}
        title="Confirm Title"
        message="Proceed?"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('calls onCancel when cancel button is clicked', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmModal
        isOpen={true}
        title="Confirm Title"
        message="Proceed?"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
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
