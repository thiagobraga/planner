import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ColumnDeleteModal } from '../ColumnDeleteModal';

function renderModal(props: Partial<React.ComponentProps<typeof ColumnDeleteModal>> = {}) {
  const onDelete = props.onDelete ?? vi.fn();
  const onCancel = props.onCancel ?? vi.fn();

  return render(
    <ColumnDeleteModal
      isOpen={props.isOpen ?? true}
      title={props.title ?? 'Doing'}
      message={props.message ?? 'This column has 3 task(s). Choose a status to move them to before deleting it.'}
      reassignOptions={props.reassignOptions ?? [{ value: 'done', label: 'Done' }]}
      selectedReassignToId={props.selectedReassignToId ?? 'done'}
      errorMessage={props.errorMessage ?? null}
      onChangeReassignToId={props.onChangeReassignToId ?? vi.fn()}
      onDelete={onDelete}
      onCancel={onCancel}
    />,
  );
}

describe('ColumnDeleteModal', () => {
  it('shows the column name, message and reassignment choice, and deletes on confirm', () => {
    const onDelete = vi.fn();
    renderModal({ onDelete });

    expect(screen.getByRole('heading', { name: 'Delete "Doing"?' })).toBeInTheDocument();
    expect(screen.getByText('This column has 3 task(s). Choose a status to move them to before deleting it.')).toBeInTheDocument();
    expect(screen.getByLabelText('Reassign tasks to')).toHaveValue('done');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it('renders the API error message when present', () => {
    renderModal({ errorMessage: 'Cannot delete the last status in a collection' });

    expect(screen.getByRole('alert')).toHaveTextContent('Cannot delete the last status in a collection');
  });

  it('closes on Escape and overlay click', () => {
    const onCancel = vi.fn();
    renderModal({ onCancel });

    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByRole('dialog'));

    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('does not render when closed', () => {
    renderModal({ isOpen: false });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
