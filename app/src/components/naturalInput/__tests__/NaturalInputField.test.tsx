import { createRef } from 'react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { typeText } from '../../../test/editableText';
import { createTestQueryClient, renderWithProviders } from '../../../test/render';
import type { ApiCollection, LabelSummary } from '../../../types/api';
import type { NaturalInputFieldHandle, NaturalInputFieldProps } from '../../../types/naturalInputField';
import { blurOnEscape, getCaret } from '../../../utils/editableText';

vi.mock('../../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/client')>()),
  fetchCollections: async () => [{ id: 'col-calls', name: 'Calls', isArchived: false }] as ApiCollection[],
  fetchLabels: async (): Promise<LabelSummary[]> => [{ id: 'label-home', name: 'home', color: '#000' }],
}));

const { NaturalInputField } = await import('../NaturalInputField');

const SENTENCE = 'call anna on friday at 6 pm @calls !!';

async function renderField(props: Partial<NaturalInputFieldProps> = {}) {
  const onSubmit = vi.fn<NaturalInputFieldProps['onSubmit']>();
  const client = createTestQueryClient();
  const { container } = renderWithProviders(
    <>
      <NaturalInputField label="New task" textClassName="text-sm leading-6" showChips="focused" onSubmit={onSubmit} {...props} />
      <button type="button">Elsewhere</button>
    </>,
    client,
  );
  const field = screen.getByRole('textbox', { name: 'New task' });
  return {
    field,
    onSubmit,
    tinted: () => [...container.querySelectorAll('mark')].map((mark) => mark.textContent),
    type: async (text: string) => {
      act(() => field.focus());
      await waitFor(() => expect(client.isFetching()).toBe(0));
      typeText(field, text);
    },
    leave: () => act(() => screen.getByRole('button', { name: 'Elsewhere' }).focus()),
  };
}

const chipRow = () => screen.queryByRole('group', { name: 'Recognized in the text' });
const remove = (name: string) => screen.getByRole('button', { name });

describe('NaturalInputField', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 14, 5) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('tints the recognised words and lights their slots while typing', async () => {
    const { type, tinted } = await renderField();
    await type(SENTENCE);

    expect(tinted()).toEqual(['on friday', 'at 6 pm', '@calls', '!!']);
    const row = within(chipRow()!);
    ['12/25', '18:00', 'Calls', 'P2'].forEach((value) => expect(row.getByText(value)).toBeInTheDocument());
  });

  it('Enter submits the clean title with the fields, then clears the field', async () => {
    const { field, type, tinted, onSubmit } = await renderField();
    await type(SENTENCE);
    fireEvent.keyDown(field, { key: 'Enter' });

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
      'enter',
    );
    expect(field).toBeEmptyDOMElement();
    expect(tinted()).toEqual([]);
    expect(chipRow()).not.toBeInTheDocument();
  });

  it('does not submit blank text', async () => {
    const { field, type, leave, onSubmit } = await renderField({ submitOnBlur: true });
    await type('   ');
    fireEvent.keyDown(field, { key: 'Enter' });
    leave();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  describe('removing a recognition', () => {
    it('returns the words to the title and empties the slot', async () => {
      const { field, type, tinted, onSubmit } = await renderField({ showChips: 'always' });
      await type(SENTENCE);
      fireEvent.click(remove('Remove date'));

      expect(field).toHaveTextContent(SENTENCE);
      expect(tinted()).toEqual(['at 6 pm', '@calls', '!!']);
      expect(screen.queryByRole('button', { name: 'Remove date' })).not.toBeInTheDocument();
      fireEvent.keyDown(field, { key: 'Enter' });
      expect(onSubmit.mock.lastCall?.[0]).toMatchObject({ title: 'call anna on friday', dueTime: '18:00' });
      expect(onSubmit.mock.lastCall?.[0].dueDate).toBeUndefined();
    });

    it('does not submit a field that submits on blur, and keeps the field focused', async () => {
      const { field, type, onSubmit } = await renderField({ submitOnBlur: true });
      await type(SENTENCE);
      const button = remove('Remove time');
      expect(fireEvent.mouseDown(button)).toBe(false);
      fireEvent.click(button);

      expect(field).toHaveFocus();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('works from the keyboard and goes back to the end of the text', async () => {
      const { field, type, onSubmit } = await renderField({ submitOnBlur: true });
      await type(SENTENCE);
      act(() => remove('Remove priority').focus());
      expect(chipRow()).toBeInTheDocument();
      fireEvent.click(remove('Remove priority'));

      expect(field).toHaveFocus();
      expect(getCaret(field)).toEqual({ start: SENTENCE.length, end: SENTENCE.length });
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });

  describe('when the row shows', () => {
    it('focused: only with focus and something recognised', async () => {
      const { type, leave } = await renderField();
      expect(chipRow()).not.toBeInTheDocument();
      await type('call anna');
      expect(chipRow()).not.toBeInTheDocument();
      await type('call anna tomorrow');
      expect(chipRow()).toBeInTheDocument();
      leave();
      expect(chipRow()).not.toBeInTheDocument();
    });

    it('always: from the start, without focus', async () => {
      await renderField({ showChips: 'always' });
      expect(chipRow()).toBeInTheDocument();
    });
  });

  describe('names that do not exist yet', () => {
    const TEXT = 'water the plants @Garden #garden #home';

    it('are tinted and marked in their slots', async () => {
      const { type, tinted } = await renderField();
      await type(TEXT);
      expect(tinted()).toEqual(['@Garden', '#garden', '#home']);
      const slots = [...chipRow()!.children].map((slot) => slot.textContent);
      expect(slots).toEqual(expect.arrayContaining(['New collection: Garden', 'New tag: garden', 'Tag: home']));
    });

    it('are submitted to be created', async () => {
      const { field, type, onSubmit } = await renderField();
      await type(TEXT);
      fireEvent.keyDown(field, { key: 'Enter' });
      expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
        { title: 'water the plants', newCollectionName: 'Garden', labelIds: ['label-home'], newTagNames: ['garden'] },
        'enter',
      );
    });

    it('go back to the title when they are refused', async () => {
      const { field, type, onSubmit, tinted } = await renderField();
      await type(TEXT);
      fireEvent.click(remove('Remove collection'));
      fireEvent.click(remove('Remove tag garden'));
      expect(tinted()).toEqual(['#home']);
      fireEvent.keyDown(field, { key: 'Enter' });
      expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
        { title: 'water the plants @Garden #garden', labelIds: ['label-home'], newTagNames: [] },
        'enter',
      );
    });
  });

  describe('submitting on blur', () => {
    it('submits when focus leaves the field and its row', async () => {
      const { field, type, leave, onSubmit } = await renderField({ submitOnBlur: true });
      await type('call anna tomorrow');
      leave();
      expect(onSubmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: 'call anna', dueDate: '2026-12-23' }), 'blur');
      expect(field).toBeEmptyDOMElement();
    });

    it('is off unless asked for', async () => {
      const { field, type, leave, onSubmit } = await renderField();
      await type('call anna');
      leave();
      expect(onSubmit).not.toHaveBeenCalled();
      expect(field).toHaveTextContent('call anna');
    });

    it('does not submit twice when the submit itself takes focus away', async () => {
      const onSubmit = vi.fn(() => {
        (document.activeElement as HTMLElement).blur();
      });
      const { field, type } = await renderField({ submitOnBlur: true, onSubmit });
      await type('call anna');
      fireEvent.keyDown(field, { key: 'Enter' });
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
  });

  describe('while the mouse button that takes focus away is down', () => {
    const press = (type: 'mouseDown' | 'mouseUp') => fireEvent[type](screen.getByRole('button', { name: 'Elsewhere' }));

    it('keeps the row, so the click lands where it was aimed, and submits after it', async () => {
      const { type, leave, onSubmit } = await renderField({ submitOnBlur: true });
      await type('call anna tomorrow');
      press('mouseDown');
      leave();
      expect(chipRow()).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();

      press('mouseUp');
      await waitFor(() => expect(onSubmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: 'call anna' }), 'blur'));
      expect(chipRow()).not.toBeInTheDocument();
    });

    it('stays open when the click gives focus back', async () => {
      const { field, type, leave, onSubmit } = await renderField({ submitOnBlur: true });
      await type('call anna tomorrow');
      press('mouseDown');
      leave();
      act(() => field.focus());
      press('mouseUp');
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

      expect(chipRow()).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('submits at once when there is no row to close', async () => {
      const { type, leave, onSubmit } = await renderField({ submitOnBlur: true });
      await type('call anna');
      press('mouseDown');
      leave();
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
  });

  describe('when the submit fails', () => {
    it('brings the text back with what was undone in it', async () => {
      const onSubmit = vi.fn(() => Promise.reject(new Error('offline')));
      const { field, type, tinted } = await renderField({ onSubmit });
      await type('watch friday tomorrow');
      fireEvent.click(remove('Remove date'));
      await type('watch friday !!');
      fireEvent.keyDown(field, { key: 'Enter' });
      expect(field).toBeEmptyDOMElement();

      await waitFor(() => expect(field).toHaveTextContent('watch friday !!'));
      expect(tinted()).toEqual(['!!']);
    });

    it('leaves what was typed since then alone', async () => {
      let fail = () => {};
      const onSubmit = vi.fn(() => new Promise<void>((_, reject) => { fail = () => reject(new Error('offline')); }));
      const { field, type } = await renderField({ onSubmit });
      await type('call anna');
      fireEvent.keyDown(field, { key: 'Enter' });
      await type('buy soap');
      await act(async () => fail());
      expect(field).toHaveTextContent('buy soap');
    });
  });

  describe('for the surface around it', () => {
    it('hands over keys first, so an Escape can leave the field and save the draft', async () => {
      const { field, type, onSubmit } = await renderField({ submitOnBlur: true, onKeyDown: blurOnEscape });
      await type('call anna');
      fireEvent.keyDown(field, { key: 'Escape' });
      expect(field).not.toHaveFocus();
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it('reports every change of the text and submits or rewrites it on demand', async () => {
      const ref = createRef<NaturalInputFieldHandle>();
      const onTextChange = vi.fn();
      const { field, type, onSubmit } = await renderField({ ref, onTextChange });
      await type('- call anna');
      act(() => ref.current?.setText('call anna'));
      expect(field).toHaveTextContent('call anna');
      act(() => ref.current?.submit());

      expect(onSubmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: 'call anna' }), 'button');
      expect(onTextChange.mock.calls).toEqual([['- call anna'], ['call anna'], ['']]);
    });

    it('takes focus on mount with the caret at the end', async () => {
      const { field } = await renderField({ autoFocus: true, initialText: 'Buy milk' });
      expect(field).toHaveFocus();
      expect(getCaret(field)).toEqual({ start: 8, end: 8 });
    });
  });

  describe('editing an existing title', () => {
    const edit = (props: Partial<NaturalInputFieldProps> = {}) =>
      renderField({ initialText: 'lunch friday with anna', submitOnBlur: true, ...props });

    it('recognises only what is added, and keeps the new title once submitted', async () => {
      const { field, type, tinted, leave, onSubmit } = await edit();
      await type('lunch friday with anna at 1pm #garden');
      expect(tinted()).toEqual(['at 1pm', '#garden']);

      fireEvent.keyDown(field, { key: 'Enter' });
      expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ title: 'lunch friday with anna', dueTime: '13:00', newTagNames: ['garden'] }),
        'enter',
      );
      expect(field).toHaveTextContent('lunch friday with anna at 1pm #garden');
      leave();
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it.each(['lunch friday with anna', ''])('submits "%s" on blur, so the surface can end the edit', async (text) => {
      const { type, leave, onSubmit } = await edit();
      await type(text);
      leave();
      expect(onSubmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: text }), 'blur');
    });

    it('can be submitted again after a failure', async () => {
      const onSubmit = vi.fn(() => Promise.reject(new Error('offline')));
      const { field, type } = await edit({ onSubmit });
      await type('dinner');
      fireEvent.keyDown(field, { key: 'Enter' });
      await act(async () => {});
      fireEvent.keyDown(field, { key: 'Enter' });
      await act(async () => {});
      expect(onSubmit).toHaveBeenCalledTimes(2);
      expect(field).toHaveTextContent('dinner');
    });
  });
});
