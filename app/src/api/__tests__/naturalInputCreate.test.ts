import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NaturalInputSubmission } from '../../types/naturalInput';
import { apiCreateLabel, fetchLabels, LABELS_KEY } from '../labels';
import { createTaskFromDraft } from '../naturalInputCreate';
import { queryClient } from '../queryClient';
import { apiCreateTask, apiMoveTask } from '../tasks';
import { ApiError } from '../transport';
import { typedCollectionId } from '../typedCollection';

vi.mock('../tasks', () => ({
  apiCreateTask: vi.fn(async (input: object) => ({ id: 'task-1', ...input })),
  apiMoveTask: vi.fn(async () => ({ moved: [], reordered: [] })),
}));
vi.mock('../typedCollection', () => ({
  typedCollectionId: vi.fn(async ({ collectionId, newCollectionName }: Partial<NaturalInputSubmission>) =>
    collectionId ?? (newCollectionName && `id-${newCollectionName}`)),
}));
vi.mock('../labels', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../labels')>()),
  apiCreateLabel: vi.fn(async ({ name, color }: { name: string; color: string }) => ({ id: `id-${name}`, name, color })),
  fetchLabels: vi.fn(async () => []),
}));

const draft = (fields: Partial<NaturalInputSubmission> = {}): NaturalInputSubmission => ({
  title: 'call anna',
  labelIds: [],
  newTagNames: [],
  ...fields,
});

/** The body as it goes over the wire, without the keys JSON drops. */
const sentTask = () => JSON.parse(JSON.stringify(vi.mocked(apiCreateTask).mock.lastCall?.[0]));

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

describe('createTaskFromDraft', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
  });
  afterEach(() => queryClient.clear());

  it('sends the place defaults when nothing was typed over them', async () => {
    await createTaskFromDraft(draft(), {
      collectionId: 'work',
      sectionId: 'today',
      dueDate: '2026-12-22',
      priority: 4,
      orderValue: 3000,
    });

    expect(sentTask()).toMatchObject({
      title: 'call anna',
      collectionId: 'work',
      sectionId: 'today',
      dueDate: '2026-12-22',
      priority: 4,
      orderValue: 3000,
    });
    expect(apiCreateLabel).not.toHaveBeenCalled();
  });

  it('returns the created task', async () => {
    expect(await createTaskFromDraft(draft())).toMatchObject({ id: 'task-1', title: 'call anna' });
  });

  it('sends every typed field, with the time zone its times are in', async () => {
    const recurrenceRule = { type: 'daily' as const, interval: 1 };
    await createTaskFromDraft(
      draft({
        dueDate: '2026-12-25',
        dueTime: '18:00',
        durationMinutes: 30,
        deadlineDate: '2026-12-31',
        deadlineTime: '09:00',
        labelIds: ['label-1'],
        recurrenceRule,
      }),
    );

    expect(sentTask()).toEqual({
      title: 'call anna',
      dueDate: '2026-12-25',
      dueTime: '18:00',
      dueTimezone: ZONE,
      durationMinutes: 30,
      deadlineDate: '2026-12-31',
      deadlineTime: '09:00',
      deadlineTimezone: ZONE,
      labelIds: ['label-1'],
      recurrenceRule,
    });
  });

  it('lets a typed date and priority win over the place', async () => {
    await createTaskFromDraft(draft({ dueDate: '2026-12-25', priority: 1 }), { dueDate: '2026-12-22', priority: 4 });
    expect(sentTask()).toMatchObject({ dueDate: '2026-12-25', priority: 1 });
  });

  it('moves the task to a typed collection, out of the section and parent it was typed in', async () => {
    await createTaskFromDraft(draft({ collectionId: 'calls' }), {
      collectionId: 'work',
      sectionId: 'today',
      parentTaskId: 'parent',
      depth: 1,
      orderValue: 3000,
    });

    expect(sentTask()).toEqual({ title: 'call anna', collectionId: 'calls' });
  });

  it('files the task in a typed collection that does not exist yet, out of the place it was typed in', async () => {
    await createTaskFromDraft(draft({ newCollectionName: 'Garden' }), { collectionId: 'work', sectionId: 'today', statusId: 'doing' });

    expect(sentTask()).toEqual({ title: 'call anna', collectionId: 'id-Garden' });
    expect(apiMoveTask).not.toHaveBeenCalled();
  });

  it('creates no task when the collection cannot be created', async () => {
    const failure = new ApiError({ message: 'down', code: 'HTTP_ERROR', status: 500 });
    vi.mocked(typedCollectionId).mockRejectedValueOnce(failure);

    await expect(createTaskFromDraft(draft({ newCollectionName: 'Garden' }))).rejects.toBe(failure);
    expect(apiCreateTask).not.toHaveBeenCalled();
  });

  it('keeps the section and parent when the typed collection is the one of the place', async () => {
    const place = { collectionId: 'work', sectionId: 'today', parentTaskId: 'parent', depth: 1, orderValue: 3000 };
    await createTaskFromDraft(draft({ collectionId: 'work' }), place);

    expect(sentTask()).toEqual({ title: 'call anna', ...place });
  });

  it('files the created task under the status of the place', async () => {
    const created = await createTaskFromDraft(draft(), { collectionId: 'work', statusId: 'doing' });

    expect(sentTask()).toEqual({ title: 'call anna', collectionId: 'work' });
    expect(apiMoveTask).toHaveBeenCalledExactlyOnceWith('task-1', {
      parentTaskId: null,
      collectionId: 'work',
      statusId: 'doing',
      scope: { kind: 'status', collectionId: 'work', statusId: 'doing' },
      position: Number.MAX_SAFE_INTEGER,
    });
    expect(created).toMatchObject({ id: 'task-1', statusId: 'doing' });
  });

  it('leaves the status of the place behind when a collection was typed', async () => {
    await createTaskFromDraft(draft({ collectionId: 'calls' }), { collectionId: 'work', statusId: 'doing' });

    expect(sentTask()).toEqual({ title: 'call anna', collectionId: 'calls' });
    expect(apiMoveTask).not.toHaveBeenCalled();
  });

  it('puts a time typed without a date on the day of the place, or today where it has none', async () => {
    const timed = draft({ dueTime: '15:00', impliedDueDate: '2026-12-22' });

    await createTaskFromDraft(timed, { dueDate: '2026-12-28' });
    expect(sentTask()).toMatchObject({ dueDate: '2026-12-28', dueTime: '15:00' });

    await createTaskFromDraft(timed);
    expect(sentTask()).toMatchObject({ dueDate: '2026-12-22', dueTime: '15:00' });
  });

  it('creates new labels first, under a name the API accepts', async () => {
    await createTaskFromDraft(draft({ labelIds: ['label-1'], newTagNames: ['Saúde', 'follow-up'] }));

    expect(vi.mocked(apiCreateLabel).mock.calls.map(([{ name }]) => name)).toEqual(['Saude', 'follow_up']);
    expect(sentTask().labelIds).toEqual(['label-1', 'id-Saude', 'id-follow_up']);
  });

  it('makes a created label known to the next draft', async () => {
    const existing = { id: 'label-1', name: 'home', color: '#000' };
    queryClient.setQueryData(LABELS_KEY, [existing]);

    await createTaskFromDraft(draft({ newTagNames: ['errand'] }));

    expect(queryClient.getQueryData(LABELS_KEY)).toEqual([existing, expect.objectContaining({ id: 'id-errand' })]);
  });

  it('uses the existing label when another request created it first', async () => {
    vi.mocked(apiCreateLabel).mockRejectedValueOnce(new ApiError({ message: 'exists', code: 'CONFLICT', status: 409 }));
    vi.mocked(fetchLabels).mockResolvedValueOnce([{ id: 'label-9', name: 'errand', color: '#000' }]);

    await createTaskFromDraft(draft({ newTagNames: ['Errand'] }));

    expect(sentTask().labelIds).toEqual(['label-9']);
  });

  it('creates one label for two tasks typed in a row', async () => {
    await Promise.all([
      createTaskFromDraft(draft({ newTagNames: ['Errand'] })),
      createTaskFromDraft(draft({ newTagNames: ['errand'] })),
    ]);

    expect(apiCreateLabel).toHaveBeenCalledTimes(1);
    expect(vi.mocked(apiCreateTask).mock.calls.map(([{ labelIds }]) => labelIds)).toEqual([['id-Errand'], ['id-Errand']]);
  });

  it('creates no task when a label cannot be created', async () => {
    const failure = new ApiError({ message: 'down', code: 'HTTP_ERROR', status: 500 });
    vi.mocked(apiCreateLabel).mockRejectedValueOnce(failure);

    await expect(createTaskFromDraft(draft({ newTagNames: ['errand'] }))).rejects.toBe(failure);
    expect(apiCreateTask).not.toHaveBeenCalled();
  });
});
