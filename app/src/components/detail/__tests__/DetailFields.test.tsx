import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useQuery } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchTaskDetail, setCurrentUserId } from '../../../api/client';
import { taskDetailQueryKey } from '../../../api/detailKeys';
import type { CustomField, TaskFieldValue } from '../../../contracts/customField';
import type { TaskDetailDto, TaskDetailTask } from '../../../contracts/taskDetail';
import { customField, fieldValue } from '../../../test/customFields';
import { createTestQueryClient, queriesSettled, renderWithProviders } from '../../../test/render';
import { DetailProperties } from '../DetailProperties';

vi.mock('../../../utils/socket', () => ({ getSocketId: () => 'socket-1', getSocket: () => ({ on: vi.fn(), off: vi.fn() }) }));
vi.mock('../../../utils/authEvents', () => ({ notifyUnauthorized: () => {} }));
vi.mock('../../../utils/offlineQueue', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../utils/offlineQueue')>()), isOnline: () => true }));

const TASK = '11111111-1111-4111-8111-111111111111';
const ME = 'user-me';
const PR_URL = 'https://github.com/o/r/pull/';

interface Call { method: string; path: string; body: unknown }
interface Failure { status: number; message: string; details?: Array<{ field: string; message: string }> }

/** A small stand-in for the API: it keeps the fields and values, resolves links, and can hold or refuse the next write. */
const server = {
  definitions: [] as CustomField[],
  values: [] as TaskFieldValue[],
  calls: [] as Call[],
  failure: null as Failure | null,
  held: null as Promise<void> | null,
};

const task = (): TaskDetailTask => ({
  id: TASK, title: 'Ship it', parentTaskId: null, collectionId: 'col', sectionId: null, type: 'task', isCompleted: false, statusId: null,
  priority: 4, dueDate: null, deadlineDate: null, orderValue: 0, depth: 0, dueTime: null, endTime: null, durationMinutes: null,
  deadlineTime: null, recurrenceRule: null, labels: [], fields: server.values,
});

function resolved(field: CustomField, value: string, url: string | null): TaskFieldValue {
  const href = url ?? field.linkTemplate?.replace('{value}', value) ?? null;
  return { fieldId: field.id, userId: field.userId, collectionId: field.collectionId, name: field.name, icon: field.icon, value, url, href, display: value };
}

function route(method: string, path: string, body: Record<string, unknown>): unknown {
  const [, collection, id, , fieldId] = path.split(/[/?]/);
  if (collection === 'custom-fields') {
    if (method === 'GET') return server.definitions;
    if (method === 'POST') {
      const created = customField({ id: 'field-new', linkTemplate: null, ...body, userId: body.collectionId ? null : ME, collectionId: (body.collectionId as string) ?? null });
      server.definitions = [...server.definitions, created];
      return created;
    }
    if (method === 'DELETE') {
      server.definitions = server.definitions.filter((field) => field.id !== id);
      server.values = server.values.filter((field) => field.fieldId !== id);
      return undefined;
    }
    server.definitions = server.definitions.map((field) => (field.id === id ? { ...field, ...body } : field));
    const changed = server.definitions.find((field) => field.id === id)!;
    server.values = server.values.map((field) => (field.fieldId === id ? resolved(changed, field.value, field.url) : field));
    return changed;
  }
  if (fieldId && method === 'PUT') {
    const definition = server.definitions.find((field) => field.id === fieldId)!;
    server.values = [...server.values.filter((field) => field.fieldId !== fieldId), resolved(definition, body.value as string, body.url as string | null)];
  }
  if (fieldId && method === 'DELETE') server.values = server.values.filter((field) => field.fieldId !== fieldId);
  if (fieldId) return { ...task() };
  return { task: task(), collection: { id: 'col', name: 'Work', color: '#7a9e7e' }, section: null, status: null, ancestors: [], claim: null, descendants: [] } satisfies TaskDetailDto;
}

function Panel() {
  const { data } = useQuery({ queryKey: taskDetailQueryKey(TASK), queryFn: () => fetchTaskDetail(TASK) });
  return data ? <DetailProperties task={data.task} collection={data.collection} section={null} status={null} progress={{ done: 0, total: 0 }} claim={null} /> : null;
}

let client = createTestQueryClient();

async function renderPanel() {
  client = createTestQueryClient();
  renderWithProviders(<Panel />, client);
  return screen.findByRole('button', { name: 'Add field' });
}

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const writes = () => server.calls.filter((call) => call.method !== 'GET');

beforeEach(() => {
  setCurrentUserId(ME);
  Object.assign(server, { definitions: [], values: [], calls: [], failure: null, held: null });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^.*\/api\/v1/, '');
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    server.calls.push({ method, path, body });
    if (method !== 'GET') {
      await server.held;
      const failure = server.failure;
      if (failure) {
        server.failure = null;
        return { ok: false, status: failure.status, json: async () => ({ error: { code: 'ERROR', message: failure.message, details: failure.details } }) };
      }
    }
    const reply = route(method, path, body);
    return { ok: true, status: reply === undefined ? 204 : 200, json: async () => reply };
  }));
});

afterEach(async () => {
  await queriesSettled(client);
  cleanup();
  vi.unstubAllGlobals();
  setCurrentUserId(null);
});

describe('adding a field to a task', () => {
  it('sets a value on an existing field and returns focus to Add field', async () => {
    server.definitions = [customField({ linkTemplate: `${PR_URL}{value}` })];
    const add = await renderPanel();
    fireEvent.click(add);
    fireEvent.click(await screen.findByRole('button', { name: 'PR' }));
    expect(screen.getByLabelText('Value')).toHaveFocus();
    type('Value', ' 649 ');
    press('Save');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(writes()).toEqual([{ method: 'PUT', path: `/tasks/${TASK}/fields/field-pr`, body: { value: '649', url: null } }]);
    expect(await screen.findByRole('link', { name: 'PR 649' })).toHaveAttribute('href', `${PR_URL}649`);
    expect(add).toHaveFocus();
  });

  it('offers the collection field over a personal one with the same name, and none the task already has', async () => {
    server.definitions = [
      customField({ id: 'mine', userId: ME, collectionId: null, name: 'pr' }),
      customField({ id: 'theirs', name: 'PR' }),
      customField({ id: 'branch', name: 'Branch', icon: 'branch' }),
      customField({ id: 'design', userId: ME, collectionId: null, name: 'Design', icon: 'design' }),
    ];
    server.values = [fieldValue({ fieldId: 'branch', name: 'Branch', icon: 'branch', value: 'feat/x' })];
    fireEvent.click(await renderPanel());
    await screen.findByRole('button', { name: 'PR' });
    const offered = within(screen.getByRole('list', { name: 'Fields' })).getAllByRole('button').map((button) => button.textContent);
    expect(offered).toEqual(['PR', 'Design']);
  });

  it('shows the new value at once, without a link until the server resolves it', async () => {
    server.definitions = [customField({ linkTemplate: `${PR_URL}{value}` })];
    let release = () => {};
    server.held = new Promise((resolve) => { release = resolve; });
    fireEvent.click(await renderPanel());
    fireEvent.click(await screen.findByRole('button', { name: 'PR' }));
    type('Value', '649');
    press('Save');

    expect(await screen.findByText('649')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    await act(async () => release());
    expect(await screen.findByRole('link', { name: 'PR 649' })).toBeInTheDocument();
  });

  it('closes on Escape and returns focus, without closing what is behind it', async () => {
    const onWindowKeyDown = vi.fn();
    window.addEventListener('keydown', onWindowKeyDown);
    const add = await renderPanel();
    fireEvent.click(add);
    const dialog = screen.getByRole('dialog', { name: 'Add field' });
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    window.removeEventListener('keydown', onWindowKeyDown);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(add).toHaveFocus();
    expect(onWindowKeyDown).not.toHaveBeenCalled();
  });
});

describe('changing a value', () => {
  beforeEach(() => {
    server.definitions = [customField({ linkTemplate: `${PR_URL}{value}` })];
    server.values = [fieldValue({ href: `${PR_URL}649` })];
  });

  it('saves a new value and its own link', async () => {
    await renderPanel();
    const edit = screen.getByRole('button', { name: 'Edit PR' });
    fireEvent.click(edit);
    expect(screen.getByLabelText('Value')).toHaveValue('649');
    type('Value', '650');
    type('Link (optional)', 'https://example.org/650');
    press('Save');
    expect(await screen.findByRole('link', { name: 'PR 650' })).toHaveAttribute('href', 'https://example.org/650');
    expect(writes()[0].body).toEqual({ value: '650', url: 'https://example.org/650' });
    await waitFor(() => expect(edit).toHaveFocus());
  });

  it('puts the old value back when the save fails, and keeps what was typed with the error', async () => {
    server.failure = { status: 500, message: 'Try again later' };
    await renderPanel();
    press('Edit PR');
    type('Value', '650');
    press('Save');
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again later');
    expect(screen.getByRole('link', { name: 'PR 649' })).toHaveAttribute('href', `${PR_URL}649`);
    expect(screen.getByLabelText('Value')).toHaveValue('650');
  });

  it('shows a refused link next to its input', async () => {
    server.failure = { status: 400, message: 'Validation failed', details: [{ field: 'url', message: 'Must be an http or https address' }] };
    await renderPanel();
    press('Edit PR');
    type('Link (optional)', 'ftp://x');
    press('Save');
    await waitFor(() => expect(screen.getByLabelText('Link (optional)')).toHaveAccessibleDescription('Must be an http or https address'));
    expect(screen.getByLabelText('Link (optional)')).toBeInvalid();
    expect(screen.queryByText('Validation failed')).not.toBeInTheDocument();
  });

  it('clears the value and moves focus to Add field', async () => {
    const add = await renderPanel();
    press('Edit PR');
    press('Clear value');
    await waitFor(() => expect(screen.queryByText('649')).not.toBeInTheDocument());
    expect(writes()).toEqual([{ method: 'DELETE', path: `/tasks/${TASK}/fields/field-pr`, body: {} }]);
    expect(add).toHaveFocus();
  });

  it('brings a value back and says why when clearing fails', async () => {
    server.failure = { status: 403, message: 'You cannot change this task' };
    await renderPanel();
    press('Edit PR');
    press('Clear value');
    expect(await screen.findByRole('alert')).toHaveTextContent('You cannot change this task');
    expect(screen.getByRole('link', { name: 'PR 649' })).toBeInTheDocument();
  });

  it('keeps Tab inside the popover', async () => {
    await renderPanel();
    press('Edit PR');
    const buttons = within(screen.getByRole('dialog')).getAllByRole('button');
    const last = buttons[buttons.length - 1];
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(screen.getByLabelText('Value')).toHaveFocus();
    fireEvent.keyDown(screen.getByLabelText('Value'), { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });

  it('closes when the user presses outside it', async () => {
    await renderPanel();
    press('Edit PR');
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('who may change a field', () => {
  it('shows another person\'s personal field without edit controls', async () => {
    server.values = [
      fieldValue({ fieldId: 'a', userId: 'someone-else', collectionId: null, name: 'Theirs', value: 'x' }),
      fieldValue({ fieldId: 'b', userId: ME, collectionId: null, name: 'Mine', value: 'y' }),
      fieldValue({ fieldId: 'c', name: 'Shared', value: 'z' }),
    ];
    await renderPanel();
    expect(screen.getByText('Theirs')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Theirs' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Mine' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Shared' })).toBeInTheDocument();
  });
});
