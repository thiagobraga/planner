import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestQueryClient } from '../../test/render';
import type { ApiCollection, LabelSummary } from '../../types/api';

const collections = [
  { id: 'col-old', name: 'Calls', isArchived: true },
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

/** The draft once collections and labels have loaded. */
async function setup() {
  const client = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useNaturalInputDraft(), { wrapper });
  await waitFor(() => expect(client.isFetching()).toBe(0));
  return result;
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
    act(() => draft.current.setText('call anna on friday at 6 pm #calls !! @saúde @errand'));

    expect(draft.current.text).toBe('call anna on friday at 6 pm #calls !! @saúde @errand');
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
});
