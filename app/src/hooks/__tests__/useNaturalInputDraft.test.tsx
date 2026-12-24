import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestQueryClient } from '../../test/render';
import type { ApiCollection, LabelSummary } from '../../types/api';

const collections = [
  { id: 'col-old', name: 'Calls', isArchived: true },
  { id: 'col-attic', name: 'Attic', isArchived: true },
  { id: 'col-calls', name: 'Calls', isArchived: false },
  { id: 'col-work', name: 'Work', isArchived: false },
] as ApiCollection[];
const labels: LabelSummary[] = [{ id: 'label-saude', name: 'saude', color: '#000' }];

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  fetchCollections: async () => collections,
  fetchLabels: async () => labels,
}));

const { useNaturalInputDraft } = await import('../useNaturalInputDraft');

function render(initialText?: string) {
  const client = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result, rerender } = renderHook((title?: string) => useNaturalInputDraft({ initialText: title }), {
    wrapper,
    initialProps: initialText,
  });
  return { draft: result, rerender, loaded: () => waitFor(() => expect(client.isFetching()).toBe(0)) };
}

/** The draft once collections and labels have loaded. */
async function setup(initialText?: string) {
  const { draft, loaded } = render(initialText);
  await loaded();
  return draft;
}

const kinds = (draft: ReturnType<typeof useNaturalInputDraft>) => draft.parse.spans.map(({ kind }) => kind);

describe('useNaturalInputDraft', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 14, 5) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves a typed sentence to a clean title and ids', async () => {
    const draft = await setup();
    act(() => draft.current.setText('call anna on friday at 6 pm @calls !! #saúde #errand'));

    expect(draft.current.text).toBe('call anna on friday at 6 pm @calls !! #saúde #errand');
    expect(kinds(draft.current)).toEqual(['date', 'time', 'collection', 'priority', 'tag', 'tag']);
    expect(draft.current.submission()).toEqual({
      title: 'call anna',
      dueDate: '2026-12-25',
      dueTime: '18:00',
      priority: 2,
      collectionId: 'col-calls',
      labelIds: ['label-saude'],
      newTagNames: ['errand'],
    });
  });

  it('names the collection and the tags that saving creates', async () => {
    const draft = await setup();
    act(() => draft.current.setText('buy seeds @Garden #saude #errand'));

    expect(draft.current.newNames).toEqual({ newCollectionName: 'Garden', newTagNames: ['errand'] });
    expect(draft.current.submission()).toEqual({
      title: 'buy seeds',
      newCollectionName: 'Garden',
      labelIds: ['label-saude'],
      newTagNames: ['errand'],
    });
  });

  it('creates nothing for a refused name', async () => {
    const draft = await setup();
    act(() => draft.current.setText('buy seeds @garden #errand'));
    act(() => draft.current.parse.spans.forEach(draft.current.dismiss));

    expect(draft.current.newNames).toEqual({ newTagNames: [] });
    expect(draft.current.submission()).toEqual({ title: 'buy seeds @garden #errand', labelIds: [], newTagNames: [] });
  });

  it('calls no name new before the known ones have loaded, but submits it to be looked up', async () => {
    const { draft, loaded } = render();
    act(() => draft.current.setText('call anna @calls #saude'));

    expect(draft.current.newNames).toEqual({ newTagNames: [] });
    expect(draft.current.submission()).toEqual({ title: 'call anna', newCollectionName: 'calls', labelIds: [], newTagNames: ['saude'] });
    await loaded();
    expect(draft.current.submission()).toMatchObject({ collectionId: 'col-calls', labelIds: ['label-saude'] });
  });

  it('leaves the name of an archived collection in the title', async () => {
    const draft = await setup();
    act(() => draft.current.setText('sort boxes @attic'));
    expect(draft.current.submission()).toEqual({ title: 'sort boxes @attic', labelIds: [], newTagNames: [] });
  });

  it('marks the date of a time typed alone as implied', async () => {
    const draft = await setup();
    act(() => draft.current.setText('lunch at 1pm'));

    expect(draft.current.parse.fields.dueDate).toBe('2026-12-22');
    expect(draft.current.submission()).toEqual({
      title: 'lunch',
      dueTime: '13:00',
      impliedDueDate: '2026-12-22',
      labelIds: [],
      newTagNames: [],
    });
  });

  it('treats the first occurrence of a repeat as a typed date', async () => {
    const draft = await setup();
    act(() => draft.current.setText('standup every friday at 9am'));
    expect(draft.current.submission()).toMatchObject({ dueDate: '2026-12-25', dueTime: '09:00' });
    expect(draft.current.submission()).not.toHaveProperty('impliedDueDate');
  });

  it('puts a dismissed part back in the title', async () => {
    const draft = await setup();
    act(() => draft.current.setText('read friday report !!'));
    act(() => draft.current.dismiss(draft.current.parse.spans[0]));

    expect(kinds(draft.current)).toEqual(['priority']);
    expect(draft.current.submission()).toEqual({ title: 'read friday report', priority: 2, labelIds: [], newTagNames: [] });
  });

  it('keeps a dismissal while its text stays, and forgets it once the text is gone', async () => {
    const draft = await setup();
    act(() => draft.current.setText('read friday'));
    act(() => draft.current.dismiss(draft.current.parse.spans[0]));

    act(() => draft.current.setText('read friday report'));
    expect(kinds(draft.current)).toEqual([]);

    act(() => draft.current.setText('read'));
    act(() => draft.current.setText('read friday'));
    expect(kinds(draft.current)).toEqual(['date']);
  });

  it('clears text and dismissals on reset', async () => {
    const draft = await setup();
    act(() => draft.current.setText('read friday'));
    act(() => draft.current.dismiss(draft.current.parse.spans[0]));
    act(() => draft.current.reset());
    expect(draft.current.text).toBe('');

    act(() => draft.current.setText('read friday'));
    expect(kinds(draft.current)).toEqual(['date']);
  });

  it('uses the typed text as the title when every word was recognised', async () => {
    const draft = await setup();
    act(() => draft.current.setText(' friday '));
    expect(draft.current.submission()).toMatchObject({ title: 'friday', dueDate: '2026-12-25' });
  });

  it('leaves the spaces of a text without fields as they were typed', async () => {
    const draft = await setup();
    act(() => draft.current.setText(' read  the report '));
    expect(draft.current.submission().title).toBe('read  the report');
  });

  describe('started from an existing title', () => {
    it('leaves everything the title already says as plain text', async () => {
      const title = 'call p1 clients friday or monday at 3pm @calls #saude #new @garden';
      const draft = await setup(title);

      expect(draft.current.text).toBe(title);
      expect(kinds(draft.current)).toEqual([]);
      expect(draft.current.submission()).toEqual({ title, labelIds: [], newTagNames: [] });
    });

    it('recognises only what is typed during the edit', async () => {
      const draft = await setup('lunch friday');
      act(() => draft.current.setText('lunch with anna friday at 1pm p1'));

      expect(kinds(draft.current)).toEqual(['time', 'priority']);
      expect(draft.current.submission()).toEqual({
        title: 'lunch with anna friday',
        dueTime: '13:00',
        impliedDueDate: '2026-12-22',
        priority: 1,
        labelIds: [],
        newTagNames: [],
      });
    });

    it('recognises a word of the title that is deleted and typed again', async () => {
      const draft = await setup('call p1 clients');
      act(() => draft.current.setText('call clients'));
      act(() => draft.current.setText('call p1 clients'));

      expect(draft.current.submission()).toMatchObject({ title: 'call clients', priority: 1 });
    });

    it.each([
      ['standup every friday', 'standup friday'],
      ['lunch on friday', 'lunch friday'],
      ['report by friday 5pm', 'report by friday'],
      ['report by friday 5pm', 'report 5pm'],
    ])('recognises nothing when "%s" is cut to "%s"', async (title, shorter) => {
      const draft = await setup(title);
      act(() => draft.current.setText(shorter));

      expect(kinds(draft.current)).toEqual([]);
      expect(draft.current.submission().title).toBe(shorter);
    });

    it('leaves a collection of the title alone when collections load after typing started', async () => {
      const { draft, loaded } = render('plan @work');
      act(() => draft.current.setText('plan the @work @calls'));
      await loaded();

      expect(draft.current.submission()).toMatchObject({ title: 'plan the @work', collectionId: 'col-calls' });
    });

    it('goes back to the title on reset', async () => {
      const draft = await setup('call p1 clients');
      act(() => draft.current.setText('clients'));
      act(() => draft.current.setText('clients p1 friday'));
      act(() => draft.current.reset());

      expect(draft.current.text).toBe('call p1 clients');
      expect(kinds(draft.current)).toEqual([]);
    });

    it('keeps the edit going when the title changes elsewhere, and resets to the new one', async () => {
      const { draft, rerender, loaded } = render('call p1 clients');
      await loaded();
      act(() => draft.current.setText('call p1 clients back'));
      rerender('call !! clients');

      expect(draft.current.text).toBe('call p1 clients back');
      expect(kinds(draft.current)).toEqual([]);

      act(() => draft.current.reset());
      expect(draft.current.text).toBe('call !! clients');
      expect(kinds(draft.current)).toEqual([]);
    });
  });
});
