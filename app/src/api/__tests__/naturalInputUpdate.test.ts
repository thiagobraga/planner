import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NaturalInputSubmission } from '../../types/naturalInput';
import type { RecurrenceRule, Task } from '../../types/task';
import { updateTaskFromDraft } from '../naturalInputUpdate';
import { queryClient } from '../queryClient';
import { ApiError, request } from '../transport';

vi.mock('../transport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../transport')>()),
  request: vi.fn(),
}));

type Reply = (body: Record<string, unknown>) => unknown;

const TASK = 'PATCH /tasks/task-1';
const MOVE = 'PATCH /tasks/task-1/move';
const NEW_LABEL = 'POST /labels';
const NEW_COLLECTION = 'POST /collections';

/** Every write the API accepted, in order. */
let writes: [endpoint: string, body: unknown][] = [];
let replies: Record<string, Reply> = {};

const fail = (error: Error): Reply => () => {
  throw error;
};

const home = { id: 'label-home', name: 'home', color: '#000' };

const task = (fields: Partial<Task> = {}): Task => ({
  id: 'task-1',
  title: 'call ana',
  priority: 2,
  collectionId: 'work',
  dueDate: '2026-12-28',
  isCompleted: false,
  orderValue: 1000,
  labels: [home],
  type: 'task',
  ...fields,
});

const draft = (fields: Partial<NaturalInputSubmission> = {}): NaturalInputSubmission => ({
  title: 'call anna',
  labelIds: [],
  newTagNames: [],
  ...fields,
});

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const failure = new ApiError({ message: 'down', code: 'HTTP_ERROR', status: 500 });

describe('updateTaskFromDraft', () => {
  beforeEach(() => {
    queryClient.clear();
    writes = [];
    replies = {
      [TASK]: (updates) => ({ id: 'task-1', ...updates }),
      [MOVE]: () => ({ moved: [], reordered: [] }),
      [NEW_LABEL]: ({ name, color }) => ({ id: `id-${String(name)}`, name, color }),
      [NEW_COLLECTION]: ({ name }) => ({ id: `id-${String(name)}`, name }),
      'GET /labels': () => [home],
      'GET /collections': () => [],
    };
    vi.mocked(request).mockImplementation(async (path, { method = 'GET', body } = {}) => {
      const endpoint = `${method} ${path}`;
      const sent = body ? JSON.parse(String(body)) : {};
      const reply = replies[endpoint](sent);
      if (method !== 'GET') writes.push([endpoint, sent]);
      return reply;
    });
  });
  afterEach(() => queryClient.clear());

  it('sends one title update when nothing was recognised', async () => {
    await updateTaskFromDraft(task(), draft());
    expect(writes).toEqual([[TASK, { title: 'call anna' }]]);
  });

  it('returns the updated task', async () => {
    expect(await updateTaskFromDraft(task(), draft({ priority: 1 }))).toEqual({ id: 'task-1', title: 'call anna', priority: 1 });
  });

  it('sends every typed field with the title, in one update, with the time zone its times are in', async () => {
    const recurrenceRule: RecurrenceRule = { type: 'daily', interval: 1 };
    const typed = {
      dueDate: '2026-12-25',
      dueTime: '18:00',
      durationMinutes: 30,
      deadlineDate: '2026-12-31',
      deadlineTime: '09:00',
      priority: 1,
      recurrenceRule,
    };
    await updateTaskFromDraft(task(), draft(typed));

    expect(writes).toEqual([
      [TASK, { title: 'call anna', ...typed, dueTimezone: ZONE, deadlineTimezone: ZONE }],
    ]);
  });

  it('sends only the date when only a date was typed', async () => {
    await updateTaskFromDraft(task({ dueTime: '09:00' }), draft({ dueDate: '2026-12-25' }));
    expect(writes).toEqual([[TASK, { title: 'call anna', dueDate: '2026-12-25' }]]);
  });

  it('puts a time typed without a date on the day the task has, or today where it has none', async () => {
    const timed = draft({ dueTime: '15:00', impliedDueDate: '2026-12-22' });

    await updateTaskFromDraft(task({ dueDate: '2026-12-28' }), timed);
    await updateTaskFromDraft(task({ dueDate: undefined }), timed);

    const sent = { title: 'call anna', dueTime: '15:00', dueTimezone: ZONE };
    expect(writes).toEqual([
      [TASK, sent],
      [TASK, { ...sent, dueDate: '2026-12-22' }],
    ]);
  });

  it('adds typed tags to the ones the task has, creating new labels first', async () => {
    await updateTaskFromDraft(task(), draft({ labelIds: ['label-1'], newTagNames: ['follow-up'] }));

    expect(writes).toEqual([
      [NEW_LABEL, expect.objectContaining({ name: 'follow_up' })],
      [TASK, { title: 'call anna', labelIds: ['label-home', 'label-1', 'id-follow_up'] }],
    ]);
  });

  it('sends a tag once when the task already has it', async () => {
    replies[NEW_LABEL] = fail(new ApiError({ message: 'exists', code: 'CONFLICT', status: 409 }));
    await updateTaskFromDraft(task(), draft({ labelIds: ['label-home'], newTagNames: ['Home'] }));

    expect(writes).toEqual([[TASK, { title: 'call anna', labelIds: ['label-home'] }]]);
  });

  describe('when the row does not know the tags of its task', () => {
    const row = task({ labels: undefined });

    it('asks for them, and keeps them next to a typed one', async () => {
      replies['GET /tasks/task-1'] = () => ({ task: { labels: [home] } });
      await updateTaskFromDraft(row, draft({ labelIds: ['label-family'] }));
      expect(writes).toEqual([[TASK, { title: 'call anna', labelIds: ['label-home', 'label-family'] }]]);
    });

    it('writes nothing rather than drop them when they cannot be read', async () => {
      replies['GET /tasks/task-1'] = fail(failure);
      await expect(updateTaskFromDraft(row, draft({ newTagNames: ['errand'], collectionId: 'calls' }))).rejects.toBe(failure);
      expect(writes).toEqual([]);
    });

    it('does not ask when no tag was typed', async () => {
      await updateTaskFromDraft(row, draft());
      expect(writes).toEqual([[TASK, { title: 'call anna' }]]);
    });
  });

  it('moves the task to a typed collection', async () => {
    await updateTaskFromDraft(task(), draft({ collectionId: 'calls', priority: 1 }));

    expect(writes).toEqual([
      [MOVE, expect.objectContaining({ collectionId: 'calls' })],
      [TASK, { title: 'call anna', priority: 1 }],
    ]);
  });

  it('creates a typed collection that does not exist yet, then moves the task to it', async () => {
    const saved = await updateTaskFromDraft(task(), draft({ newCollectionName: 'Garden' }));

    expect(writes).toEqual([
      [NEW_COLLECTION, expect.objectContaining({ name: 'Garden' })],
      [MOVE, expect.objectContaining({ collectionId: 'id-Garden' })],
      [TASK, { title: 'call anna' }],
    ]);
    expect(saved).toMatchObject({ collectionId: 'id-Garden' });
  });

  it('does not move a task that is already in the typed collection', async () => {
    await updateTaskFromDraft(task({ collectionId: 'calls' }), draft({ collectionId: 'calls' }));
    expect(writes).toEqual([[TASK, { title: 'call anna' }]]);
  });

  describe('when a step fails', () => {
    const everything = draft({ collectionId: 'calls', newTagNames: ['errand'] });

    it('leaves the task untouched if a label cannot be created', async () => {
      replies[NEW_LABEL] = fail(failure);
      await expect(updateTaskFromDraft(task(), everything)).rejects.toBe(failure);
      expect(writes).toEqual([]);
    });

    it('leaves the task untouched if the collection cannot be created', async () => {
      replies[NEW_COLLECTION] = fail(failure);
      await expect(updateTaskFromDraft(task(), draft({ newCollectionName: 'Garden' }))).rejects.toBe(failure);
      expect(writes).toEqual([]);
    });

    it('leaves the task untouched if it cannot be moved', async () => {
      replies[MOVE] = fail(failure);
      await expect(updateTaskFromDraft(task(), everything)).rejects.toBe(failure);
      expect(writes).toEqual([[NEW_LABEL, expect.objectContaining({ name: 'errand' })]]);
    });

    it('reports a failed update after the move', async () => {
      replies[TASK] = fail(failure);
      await expect(updateTaskFromDraft(task(), everything)).rejects.toBe(failure);
      expect(writes).toEqual([
        [NEW_LABEL, expect.objectContaining({ name: 'errand' })],
        [MOVE, expect.objectContaining({ collectionId: 'calls' })],
      ]);
    });
  });

  describe('when the last save of the task is still on its way', () => {
    /** Holds the first update back until `release`. */
    const holdFirstUpdate = () => {
      let release = () => {};
      const gate = new Promise<void>((resolve) => { release = resolve; });
      const send = vi.mocked(request).getMockImplementation()!;
      vi.mocked(request).mockImplementationOnce(async (...args) => {
        await gate;
        return send(...args);
      });
      return () => release();
    };

    it('waits for it, and adds to the tags it gave the task', async () => {
      replies[TASK] = ({ title }) => ({ id: 'task-1', title, labels: [home, { id: 'label-bills', name: 'bills', color: '#000' }] });
      const release = holdFirstUpdate();
      const first = updateTaskFromDraft(task(), draft({ labelIds: ['label-bills'] }));
      const second = updateTaskFromDraft(task(), draft({ title: 'call ana maria', labelIds: ['label-family'] }));
      await Promise.resolve();
      expect(writes).toEqual([]);

      release();
      await Promise.all([first, second]);
      expect(writes).toEqual([
        [TASK, { title: 'call anna', labelIds: ['label-home', 'label-bills'] }],
        [TASK, { title: 'call ana maria', labelIds: ['label-home', 'label-bills', 'label-family'] }],
      ]);
    });

    it('saves all the same when it failed', async () => {
      const release = holdFirstUpdate();
      const succeed = replies[TASK];
      replies[TASK] = () => {
        replies[TASK] = succeed;
        throw failure;
      };
      const first = updateTaskFromDraft(task(), draft());
      const second = updateTaskFromDraft(task(), draft({ title: 'call ana maria' }));
      release();

      await expect(first).rejects.toBe(failure);
      await second;
      expect(writes).toEqual([[TASK, { title: 'call ana maria' }]]);
    });

    it('takes the tags of the task, not of a save that already finished', async () => {
      replies[TASK] = ({ title }) => ({ id: 'task-1', title, labels: [home, { id: 'label-bills', name: 'bills', color: '#000' }] });
      await updateTaskFromDraft(task(), draft({ labelIds: ['label-bills'] }));
      writes = [];

      await updateTaskFromDraft(task(), draft({ labelIds: ['label-family'] }));

      expect(writes).toEqual([[TASK, { title: 'call anna', labelIds: ['label-home', 'label-family'] }]]);
    });
  });
});
