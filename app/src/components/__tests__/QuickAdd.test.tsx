import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { typeText } from '../../test/editableText';
import { createTestQueryClient, renderWithProviders } from '../../test/render';
import type { ApiCollection, LabelSummary } from '../../types/api';

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  fetchCollections: async () => [{ id: 'col-calls', name: 'Calls', isArchived: false }] as ApiCollection[],
  fetchLabels: async (): Promise<LabelSummary[]> => [],
}));

const { QuickAdd } = await import('../QuickAdd');

describe('QuickAdd', () => {
  const onClose = vi.fn();
  const onSubmit = vi.fn();

  async function renderQuickAdd(isOpen = true) {
    const client = createTestQueryClient();
    const view = renderWithProviders(<QuickAdd isOpen={isOpen} onClose={onClose} onSubmit={onSubmit} />, client);
    await waitFor(() => expect(client.isFetching()).toBe(0));
    return view;
  }

  const input = () => screen.getByRole('textbox', { name: 'Task title' });
  const addButton = () => screen.getByRole('button', { name: 'Add Task' });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 14, 5) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders nothing when isOpen is false', async () => {
    const { container } = await renderQuickAdd(false);
    expect(container.firstChild).toBeNull();
  });

  it('renders modal with a focused input when open', async () => {
    await renderQuickAdd();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(input()).toHaveFocus();
    expect(screen.getByText('Quick Add')).toBeInTheDocument();
    expect(screen.getByText('Add Task')).toBeInTheDocument();
  });

  it('does not blur the page behind the dialog', async () => {
    await renderQuickAdd();
    expect(screen.getByRole('dialog').className).not.toContain('backdrop-blur');
  });

  it('does not dim the page behind the dialog', async () => {
    await renderQuickAdd();
    expect(screen.getByRole('dialog').className).not.toContain('planner-backdrop');
  });

  it('keeps the title out of browser autofill by not being a form field', async () => {
    await renderQuickAdd();
    expect(input()).toHaveAttribute('contenteditable', 'plaintext-only');
  });

  it('enables the Add button once there is text', async () => {
    await renderQuickAdd();
    expect(addButton()).toBeDisabled();
    typeText(input(), '   ');
    expect(addButton()).toBeDisabled();
    typeText(input(), 'buy groceries');
    expect(addButton()).toBeEnabled();
  });

  it('the Add button submits the title and closes', async () => {
    await renderQuickAdd();
    typeText(input(), 'buy groceries');
    fireEvent.click(addButton());

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ title: 'buy groceries', labelIds: [], newTagNames: [] }, 'task');
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('Enter submits every recognised field', async () => {
    await renderQuickAdd();
    typeText(input(), 'call anna on friday at 6 pm @calls !!');
    fireEvent.keyDown(input(), { key: 'Enter' });

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
      {
        title: 'call anna',
        dueDate: '2026-12-25',
        dueTime: '18:00',
        collectionId: 'col-calls',
        priority: 2,
        labelIds: [],
        newTagNames: [],
      },
      'task',
    );
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  describe('while the task is being saved', () => {
    let save = { succeed: () => {}, fail: () => {} };
    beforeEach(() => {
      onSubmit.mockImplementationOnce(() => new Promise<void>((succeed, reject) => {
        save = { succeed, fail: () => reject(new Error('Unavailable')) };
      }));
    });

    it('brings the text back with an error line when it fails', async () => {
      await renderQuickAdd();
      typeText(input(), 'buy seeds @Garden #errand tomorrow');
      fireEvent.click(screen.getByRole('button', { name: 'Remove date' }));
      fireEvent.keyDown(input(), { key: 'Enter' });
      await act(async () => save.fail());

      expect(input()).toHaveTextContent('buy seeds @Garden #errand tomorrow');
      expect(screen.queryByRole('button', { name: 'Remove date' })).not.toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('Could not add task. Try again.');
      expect(onClose).not.toHaveBeenCalled();
    });

    it('stays open when the next task is half typed by then', async () => {
      await renderQuickAdd();
      typeText(input(), 'buy seeds');
      fireEvent.keyDown(input(), { key: 'Enter' });
      typeText(input(), 'buy pots');
      await act(async () => save.succeed());

      expect(onClose).not.toHaveBeenCalled();
      expect(input()).toHaveTextContent('buy pots');
    });

    it('does not close a dialog opened again since', async () => {
      const { unmount } = await renderQuickAdd();
      typeText(input(), 'buy seeds');
      fireEvent.keyDown(input(), { key: 'Enter' });
      unmount();
      await act(async () => save.succeed());
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  it('always shows the slots, and fills them with what is recognised', async () => {
    await renderQuickAdd();
    const row = within(screen.getByRole('group', { name: 'Recognized in the text' }));
    expect(row.queryByRole('button')).not.toBeInTheDocument();

    typeText(input(), 'meeting tomorrow');
    expect(row.getByText('12/23')).toBeInTheDocument();
    expect(screen.queryByText(/Recognized:/)).not.toBeInTheDocument();
  });

  it('is empty again when reopened', async () => {
    const client = createTestQueryClient();
    const quickAdd = (isOpen: boolean) => (
      <QueryClientProvider client={client}>
        <QuickAdd isOpen={isOpen} onClose={onClose} onSubmit={onSubmit} />
      </QueryClientProvider>
    );
    const { rerender } = render(quickAdd(true));
    await waitFor(() => expect(client.isFetching()).toBe(0));
    typeText(input(), 'buy groceries');

    rerender(quickAdd(false));
    rerender(quickAdd(true));
    await waitFor(() => expect(client.isFetching()).toBe(0));

    expect(input()).toBeEmptyDOMElement();
    expect(addButton()).toBeDisabled();
  });

  it('Escape key calls onClose', async () => {
    await renderQuickAdd();
    fireEvent.keyDown(input(), { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('clicking overlay background calls onClose', async () => {
    await renderQuickAdd();
    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalled();
  });

  it('does not submit empty input', async () => {
    await renderQuickAdd();
    fireEvent.click(addButton());
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each([
    ['( Team standup', 'Team standup', 'event'],
    ['- Shopping list', 'Shopping list', 'note'],
    ['* Buy groceries', 'Buy groceries', 'task'],
    ['(parenthetical) note', '(parenthetical) note', 'task'],
    ['- tomorrow', 'tomorrow', 'note'],
  ])('turns the prefix of "%s" into title "%s" and type %s', async (text, title, type) => {
    await renderQuickAdd();
    typeText(input(), text);
    fireEvent.click(addButton());
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title }), type);
  });

  it('reads the fields of a note or an event too', async () => {
    await renderQuickAdd();
    typeText(input(), '( standup tomorrow at 9am');
    fireEvent.click(addButton());
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ title: 'standup', dueDate: '2026-12-23', dueTime: '09:00' }),
      'event',
    );
  });
});
