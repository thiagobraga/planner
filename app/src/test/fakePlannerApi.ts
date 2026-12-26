import { vi } from 'vitest';
import type { CustomField } from '../contracts/customField';
import type { TaskDetailDto, TaskDetailItem } from '../contracts/taskDetail';
import type { ApiCollection, ApiSection, ApiStatus, ApiTask, LabelSummary, Preferences, TaskMoveInput } from '../types/api';
import type { CreateTaskInput } from '../types/task';
import { fmtISO } from '../utils/date';
import { addDaysISO } from '../utils/dailySections';

const collection = (id: string, name: string, isInbox = false): ApiCollection => ({
  id, name, isInbox, userId: 'user-1', parentId: null, color: '#65788a', isArchived: false, orderValue: 0, createdAt: '', updatedAt: '',
});

export const INBOX = collection('col-inbox', 'Inbox', true);
export const HOME = collection('col-home', 'Home');
export const WORK = collection('col-work', 'Work');

export const section = (id: string, name: string, collectionId: string): ApiSection => ({ id, name, collectionId, orderValue: 0 });

export const status = (id: string, name: string, orderValue: number, collectionId = HOME.id): ApiStatus => ({
  id, name, orderValue, collectionId, color: '#adb9c1', createdAt: '', updatedAt: '',
  nextStatusMode: 'default', nextStatusId: null, acceptStatusId: null, rejectStatusId: null,
});

export const label = (name: string): LabelSummary => ({ id: `label-${name}`, name, color: '#adb9c1' });

export const task = (id: string, title: string, fields: Partial<ApiTask> = {}): ApiTask => ({
  id, title, collectionId: HOME.id, priority: 4, isCompleted: false, orderValue: 0, depth: 0, type: 'task', createdAt: '2026-01-01T00:00:00Z', ...fields,
});

interface FakePlannerData {
  tasks?: ApiTask[];
  sections?: ApiSection[];
  statuses?: ApiStatus[];
  labels?: LabelSummary[];
  customFields?: CustomField[];
  /** The completion status of each collection that has one, by collection id. */
  completionStatusIds?: Record<string, string>;
  preferences?: Partial<Preferences>;
}

/** A server in memory behind `fetch`: it files tasks the way the API does, so a page shows what it would after a refetch. */
export function fakePlannerApi({ tasks: initial = [], sections = [], statuses = [], labels: initialLabels = [], customFields = [], completionStatusIds = {}, preferences = {} }: FakePlannerData = {}) {
  let tasks = initial;
  let labels = initialLabels;
  let collections = [INBOX, HOME, WORK];
  const created: CreateTaskInput[] = [];
  const updated: Record<string, unknown>[] = [];
  const failures: unknown[] = [];
  const updateFailures: unknown[] = [];
  const collectionFailures: unknown[] = [];
  const requests: string[] = [];
  const writes: { request: string; body: unknown }[] = [];
  let refused: string | null = null;
  let held: { request: string; until: Promise<void> } | null = null;

  const createTask = (input: CreateTaskInput): ApiTask => {
    const parent = tasks.find(({ id }) => id === input.parentTaskId);
    const siblings = tasks.filter(({ collectionId }) => collectionId === (input.collectionId ?? INBOX.id));
    const row = task(`created-${created.length}`, input.title, {
      collectionId: parent?.collectionId ?? input.collectionId ?? INBOX.id,
      sectionId: parent?.sectionId ?? input.sectionId ?? undefined,
      parentTaskId: input.parentTaskId,
      priority: input.priority ?? 4,
      dueDate: input.dueDate,
      dueTime: input.dueTime,
      durationMinutes: input.durationMinutes,
      recurrenceRule: input.recurrenceRule as ApiTask['recurrenceRule'],
      type: input.type ?? 'task',
      orderValue: input.orderValue ?? Math.max(-1000, ...siblings.map(({ orderValue }) => orderValue)) + 1000,
      depth: parent ? parent.depth + 1 : 0,
    });
    tasks = [...tasks, row];
    return row;
  };

  const isUnder = (row: ApiTask, id: string): boolean => {
    const parent = tasks.find((other) => other.id === row.parentTaskId);
    return Boolean(parent) && (parent!.id === id || isUnder(parent!, id));
  };

  /** Subtasks go along to a new day or collection. */
  const patchTree = (id: string, fields: Partial<ApiTask>, carried: Partial<ApiTask>) => {
    const under = new Set(tasks.filter((row) => isUnder(row, id)).map((row) => row.id));
    tasks = tasks.map((row) => (row.id === id ? { ...row, ...fields } : under.has(row.id) ? { ...row, ...carried } : row));
  };

  const updateTask = (id: string, { labelIds, ...fields }: Partial<ApiTask> & { labelIds?: string[] }): ApiTask => {
    patchTree(
      id,
      { ...fields, ...(labelIds && { labels: labels.filter((known) => labelIds.includes(known.id)) }) },
      fields.dueDate ? { dueDate: fields.dueDate } : {},
    );
    const row = tasks.find((other) => other.id === id)!;
    return { ...row, labels: row.labels ?? [] };
  };

  /** A repeating task leaves its next occurrence, a day later, in the first status. */
  const setCompleted = (id: string, isCompleted: boolean): ApiTask => {
    const before = tasks.find((other) => other.id === id)!;
    const own = statuses.filter(({ collectionId }) => collectionId === before.collectionId);
    if (isCompleted && before.recurrenceRule && before.dueDate) {
      tasks = [...tasks, { ...before, id: `${id}-next`, dueDate: addDaysISO(before.dueDate, 1), statusId: own[0]?.id ?? null }];
    }
    const statusId = isCompleted ? completionStatusIds[before.collectionId] ?? before.statusId : own[0]?.id ?? null;
    patchTree(id, { isCompleted, statusId, ...(isCompleted && { recurrenceRule: null }) }, isCompleted ? { isCompleted, statusId } : {});
    return tasks.find((other) => other.id === id)!;
  };

  const inCollection = (id: string) => ({
    tasks: tasks.filter((row) => row.collectionId === id),
    sections: sections.filter((row) => row.collectionId === id),
    statuses: statuses.filter((row) => row.collectionId === id),
    completionStatusId: completionStatusIds[id] ?? null,
    boardOrder: { status: {}, priority: {} },
  });

  /** The Daily view joins the collection and section names in, and leaves the labels out. */
  const named = (row: ApiTask): ApiTask => {
    const { name, color, isInbox } = collections.find(({ id }) => id === row.collectionId)!;
    const sectionName = sections.find(({ id }) => id === row.sectionId)?.name;
    return { ...row, collectionName: name, collectionColor: color, collectionIsInbox: isInbox, sectionName, labels: undefined };
  };

  const daily = (from: string, to: string) => {
    const today = fmtISO(new Date());
    const days = [];
    for (let date = from; date <= to; date = addDaysISO(date, 1)) {
      days.push({ date, tasks: tasks.filter(({ dueDate }) => dueDate === date).map(named) });
    }
    return { from, to, today, overdue: tasks.filter(({ dueDate }) => dueDate && dueDate < today).map(named), days };
  };

  const detail = (id: string): TaskDetailDto => {
    const item = (row: ApiTask) => ({
      parentTaskId: null, sectionId: null, statusId: null, dueDate: null, deadlineDate: null, ...row,
    }) as TaskDetailItem;
    const row = tasks.find((other) => other.id === id)!;
    const { name, color } = collections.find((other) => other.id === row.collectionId)!;
    const status = statuses.find((other) => other.id === row.statusId);
    return {
      task: {
        dueTime: null, endTime: null, durationMinutes: null, deadlineTime: null, recurrenceRule: null, ...item(row), labels: row.labels ?? [], fields: row.fields ?? [],
      },
      collection: { id: row.collectionId, name, color }, section: null, status: status ? { id: status.id, name: status.name, color: status.color } : null, ancestors: [], claim: null,
      descendants: tasks.filter((other) => isUnder(other, id)).map(item),
    };
  };

  const answer = (method: string, path: string, body: unknown): unknown => {
    const [, root, id, extra] = path.split('/');
    if (method === 'POST' && path === '/tasks') {
      created.push(body as CreateTaskInput);
      if (failures.length > 0) throw failures.pop();
      return createTask(body as CreateTaskInput);
    }
    if (method === 'PATCH' && extra === 'move') {
      const { collectionId, dueDate, sectionId, statusId, priority, parentTaskId } = body as TaskMoveInput;
      const given = Object.entries({ collectionId, dueDate, sectionId, statusId, priority }).filter(([, value]) => value !== undefined);
      const leaves = collectionId !== undefined && tasks.find((row) => row.id === id)?.collectionId !== collectionId;
      const place = leaves ? { collectionId, sectionId: undefined, statusId: null } : {};
      const isCompleted = statusId ? { isCompleted: statusId === completionStatusIds[collectionId!] } : {};
      patchTree(id, { ...place, ...isCompleted, ...Object.fromEntries(given), parentTaskId: parentTaskId ?? undefined }, place);
      return { moved: [], reordered: [] };
    }
    if (method === 'POST' && root === 'tasks' && (extra === 'complete' || extra === 'reopen')) return setCompleted(id, extra === 'complete');
    if (method === 'DELETE' && root === 'custom-fields') {
      tasks = tasks.map((row) => ({ ...row, fields: row.fields?.filter(({ fieldId }) => fieldId !== id) }));
      return {};
    }
    if (root === 'custom-fields') return customFields;
    if (method === 'POST' && root === 'tasks' && extra === 'fields') {
      const { id: valueId, fieldId, value } = body as { id: string; fieldId: string; value: string };
      const { name, icon, color, userId, collectionId } = customFields.find((field) => field.id === fieldId)!;
      const row = tasks.find((other) => other.id === id)!;
      return updateTask(id, { fields: [...(row.fields ?? []), { id: valueId, fieldId, name, icon, color, userId, collectionId, value, url: null, href: null, display: value }] });
    }
    if (method === 'PATCH' && root === 'tasks') {
      updated.push({ id, ...(body as object) });
      if (updateFailures.length > 0) throw updateFailures.pop();
      return updateTask(id, body as Partial<ApiTask>);
    }
    if (method === 'GET' && root === 'tasks') {
      if (extra === 'comments') return [];
      if (extra !== 'document') return detail(id);
      return { taskId: id, content: { type: 'doc', content: [{ type: 'paragraph' }] }, schemaVersion: 1, revision: 0, updatedAt: null, updatedBy: null };
    }
    if (method === 'DELETE' && root === 'tasks') {
      tasks = tasks.filter((row) => row.id !== id && !isUnder(row, id));
      return {};
    }
    if (method === 'POST' && path === '/labels') {
      const created = label((body as LabelSummary).name);
      labels = [...labels, created];
      return created;
    }
    if (path === '/labels') return labels;
    if (path.endsWith('/statuses/seed')) return [];
    if (method === 'POST' && path === '/collections') {
      if (collectionFailures.length > 0) throw collectionFailures.pop();
      const { name } = body as ApiCollection;
      const created = collection(`col-${name}`, name);
      collections = [...collections, created];
      return created;
    }
    if (path === '/collections') return collections;
    if (path === '/saved-colors') return [];
    if (path === '/preferences') {
      return {
        userId: 'user-1', locale: 'en', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, weekStart: 'monday', theme: 'light',
        notificationsEnabled: false, font: 'lora', showDots: true, background: 'beige', smallCaps: false, hideCompletedTasks: false,
        showNotes: true, collapsedCollectionIds: [], boardViewModes: {}, ...preferences,
      } satisfies Preferences;
    }
    if (path === '/views/inbox') return { ...inCollection(INBOX.id), collectionId: null, inboxCollectionId: INBOX.id };
    if (root === 'views') {
      const { id: collectionId, name, color, isInbox } = collections.find((row) => row.id === extra)!;
      return { ...inCollection(collectionId), collectionId, collection: { id: collectionId, name, color, isInbox } };
    }
    if (root === 'daily') return daily(id, extra);
    throw new Error(`fakePlannerApi has no ${method} ${path}`);
  };

  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const path = url.replace(/^.*\/api\/v1/, '').replace(/\?.*$/, '');
    const request = `${method} ${path}`;
    requests.push(request);
    const sent: unknown = init.body ? JSON.parse(String(init.body)) : undefined;
    if (method !== 'GET') writes.push({ request, body: sent });
    try {
      if (held?.request === request) await held.until;
      if (refused === request) {
        refused = null;
        throw new Error('Unavailable');
      }
      const body = answer(method, path, sent);
      return { ok: true, status: 200, json: async () => body };
    } catch (error) {
      return { ok: false, status: 500, json: async () => ({ error: { code: 'HTTP_ERROR', message: String(error) } }) };
    }
  });

  return {
    /** Bodies of every task creation asked for. */
    created,
    /** Bodies of every task update asked for, with the id of the task. */
    updated,
    requests,
    /** Everything sent that was not a read, in order. */
    writes,
    tasks: () => tasks,
    /** Refuses the next `request`, such as `PATCH /tasks/1`. */
    failNext: (request: string) => { refused = request; },
    /** Keeps every `request` waiting until the returned function is called. */
    hold: (request: string) => {
      let release = () => {};
      held = { request, until: new Promise<void>((resolve) => { release = resolve; }) };
      return () => { held = null; release(); };
    },
    failNextCreate: () => failures.push(new Error('Unavailable')),
    failNextUpdate: () => updateFailures.push(new Error('Unavailable')),
    failNextCollection: () => collectionFailures.push(new Error('Unavailable')),
    /** What another session would do. */
    changeTask: (id: string, fields: Partial<ApiTask>) => {
      tasks = tasks.map((row) => (row.id === id ? { ...row, ...fields } : row));
    },
    addTask: (row: ApiTask) => {
      tasks = [...tasks, row];
    },
  };
}
