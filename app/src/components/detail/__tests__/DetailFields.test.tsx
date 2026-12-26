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

function resolved(id: string, field: CustomField, value: string, url: string | null): TaskFieldValue {
  const href = url ?? field.linkTemplate?.replace('{value}', value) ?? null;
  return { id, fieldId: field.id, userId: field.userId, collectionId: field.collectionId, name: field.name, icon: field.icon, color: field.color, value, url, href, display: value };
}

function route(method: string, path: string, body: Record<string, unknown>): unknown {
  const [, collection, id, part, , valueId] = path.split(/[/?]/);
  if (path === '/saved-colors') return [];
  if (collection === 'custom-fields') {
    if (method === 'GET') {
      const asked = new URLSearchParams(path.split('?')[1]).get('collectionId');
      return asked ? server.definitions.filter((field) => field.collectionId === null || field.collectionId === asked) : server.definitions;
    }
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
    server.values = server.values.map((field) => (field.fieldId === id ? resolved(field.id, changed, field.value, field.url) : field));
    return changed;
  }
  if (part === 'fields') {
    const definition = (fieldId: unknown) => server.definitions.find((field) => field.id === fieldId)!;
    const [value, url] = [body.value as string, body.url as string | null];
    if (method === 'POST' && !server.values.some((entry) => entry.fieldId === body.fieldId && entry.value === value && entry.url === url)) {
      server.values = [...server.values, resolved(body.id as string, definition(body.fieldId), value, url)];
    }
    if (method === 'PATCH') server.values = server.values.map((entry) => (entry.id === valueId ? resolved(entry.id, definition(entry.fieldId), value, url) : entry));
    if (method === 'DELETE') server.values = server.values.filter((entry) => entry.id !== valueId);
    return { ...task() };
  }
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
    expect(writes()).toEqual([{ method: 'POST', path: `/tasks/${TASK}/fields`, body: { id: expect.any(String), fieldId: 'field-pr', value: '649', url: null } }]);
    expect(await screen.findByRole('link', { name: 'PR 649' })).toHaveAttribute('href', `${PR_URL}649`);
    expect(add).toHaveFocus();
  });

  it('offers the collection field over a personal one with the same name, and the ones the task already has', async () => {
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
    expect(offered).toEqual(['PR', 'Branch', 'Design']);
  });

  it('adds another value of a field the task already has, and adds a repeated one only once', async () => {
    server.definitions = [customField({ linkTemplate: `${PR_URL}{value}` })];
    server.values = [fieldValue({ value: '688', href: `${PR_URL}688` })];
    const add = await renderPanel();
    for (const value of ['690', '688']) {
      fireEvent.click(add);
      fireEvent.click(await screen.findByRole('button', { name: 'PR' }));
      type('Value', value);
      press('Save');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    }

    await queriesSettled(client);
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([`${PR_URL}688`, `${PR_URL}690`]);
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
    const edit = screen.getByRole('button', { name: 'Edit PR 649' });
    fireEvent.click(edit);
    expect(screen.getByLabelText('Value')).toHaveValue('649');
    type('Value', '650');
    type('Link (optional)', 'https://example.org/650');
    press('Save');
    expect(await screen.findByRole('link', { name: 'PR 650' })).toHaveAttribute('href', 'https://example.org/650');
    expect(writes()[0].body).toEqual({ value: '650', url: 'https://example.org/650' });
    await waitFor(() => expect(edit).toHaveFocus());
  });

  it('changes and clears one of several values, leaving the others', async () => {
    server.values = [fieldValue({ value: '688' }), fieldValue({ value: '690' })];
    await renderPanel();
    press('Edit PR 690');
    expect(screen.getByLabelText('Value')).toHaveValue('690');
    type('Value', '701');
    press('Save');
    expect(await screen.findByRole('link', { name: 'PR 701' })).toHaveAttribute('href', `${PR_URL}701`);
    expect(screen.getByText('688')).toBeInTheDocument();

    press('Edit PR 688');
    press('Clear value');
    await waitFor(() => expect(screen.queryByText('688')).not.toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'PR 701' })).toBeInTheDocument();
    expect(writes().map(({ method, path }) => `${method} ${path}`)).toEqual([
      `PATCH /tasks/${TASK}/fields/values/value-690`,
      `DELETE /tasks/${TASK}/fields/values/value-688`,
    ]);
  });

  it('puts the old value back when the save fails, and keeps what was typed with the error', async () => {
    server.failure = { status: 500, message: 'Try again later' };
    await renderPanel();
    press('Edit PR 649');
    type('Value', '650');
    press('Save');
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again later');
    expect(screen.getByRole('link', { name: 'PR 649' })).toHaveAttribute('href', `${PR_URL}649`);
    expect(screen.getByLabelText('Value')).toHaveValue('650');
  });

  it('shows a refused link next to its input', async () => {
    server.failure = { status: 400, message: 'Validation failed', details: [{ field: 'url', message: 'Must be an http or https address' }] };
    await renderPanel();
    press('Edit PR 649');
    type('Link (optional)', 'ftp://x');
    press('Save');
    await waitFor(() => expect(screen.getByLabelText('Link (optional)')).toHaveAccessibleDescription('Must be an http or https address'));
    expect(screen.getByLabelText('Link (optional)')).toBeInvalid();
    expect(screen.queryByText('Validation failed')).not.toBeInTheDocument();
  });

  it('clears the value and moves focus to Add field', async () => {
    const add = await renderPanel();
    press('Edit PR 649');
    press('Clear value');
    await waitFor(() => expect(screen.queryByText('649')).not.toBeInTheDocument());
    expect(writes()).toEqual([{ method: 'DELETE', path: `/tasks/${TASK}/fields/values/value-649`, body: {} }]);
    expect(add).toHaveFocus();
  });

  it('brings a value back and says why when clearing fails', async () => {
    server.failure = { status: 403, message: 'You cannot change this task' };
    await renderPanel();
    press('Edit PR 649');
    press('Clear value');
    expect(await screen.findByRole('alert')).toHaveTextContent('You cannot change this task');
    expect(screen.getByRole('link', { name: 'PR 649' })).toBeInTheDocument();
  });

  it('keeps Tab inside the popover', async () => {
    await renderPanel();
    press('Edit PR 649');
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
    press('Edit PR 649');
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('who may change a field', () => {
  it('edits the field a moved task brought from another collection', async () => {
    server.definitions = [customField({ collectionId: 'old', linkTemplate: `${PR_URL}{value}` })];
    server.values = [fieldValue({ collectionId: 'old', href: `${PR_URL}649` })];
    await renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit PR 649' }));
    press('Edit field');
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('PR'));
    expect(screen.queryByText('Only this collection')).not.toBeInTheDocument();
  });

  it('shows a field from a collection the viewer is not in without edit controls', async () => {
    server.definitions = [];
    server.values = [fieldValue({ collectionId: 'private', href: `${PR_URL}649` })];
    await renderPanel();
    expect(screen.getByRole('link', { name: 'PR 649' })).toBeInTheDocument();
    await queriesSettled(client);
    expect(screen.queryByRole('button', { name: 'Edit PR 649' })).not.toBeInTheDocument();
  });

  it('shows another person\'s personal field without edit controls', async () => {
    server.values = [
      fieldValue({ fieldId: 'a', userId: 'someone-else', collectionId: null, name: 'Theirs', value: 'x' }),
      fieldValue({ fieldId: 'b', userId: ME, collectionId: null, name: 'Mine', value: 'y' }),
      fieldValue({ fieldId: 'c', name: 'Shared', value: 'z' }),
    ];
    await renderPanel();
    expect(screen.getByText('Theirs')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Theirs x' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Mine y' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Shared z' })).toBeInTheDocument();
  });
});

describe('creating a field', () => {
  async function openCreateForm() {
    const add = await renderPanel();
    fireEvent.click(add);
    fireEvent.click(await screen.findByRole('button', { name: 'Create field' }));
    expect(screen.getByLabelText('Name')).toHaveFocus();
    return add;
  }

  it('creates a personal field and sets its value in one go', async () => {
    const add = await openCreateForm();
    type('Name', 'PR');
    press('Pull request');
    type('Link template (optional)', `${PR_URL}{value}`);
    press('Save');
    await screen.findByLabelText('Value');
    expect(screen.getByLabelText('Value')).toHaveFocus();
    type('Value', '649');
    press('Save');

    expect(await screen.findByRole('link', { name: 'PR 649' })).toHaveAttribute('href', `${PR_URL}649`);
    expect(writes()).toEqual([
      { method: 'POST', path: '/custom-fields', body: { name: 'PR', icon: 'pull-request', color: null, linkTemplate: `${PR_URL}{value}` } },
      { method: 'POST', path: `/tasks/${TASK}/fields`, body: { id: expect.any(String), fieldId: 'field-new', value: '649', url: null } },
    ]);
    await waitFor(() => expect(add).toHaveFocus());
  });

  it('creates a field with a color, keeping the form open while it is picked', async () => {
    await openCreateForm();
    type('Name', 'PR');
    press('Color No color');
    const picker = await screen.findByRole('dialog', { name: 'Change color' });
    const swatch = within(picker).getByRole('button', { name: 'Apply #7dbfb2' });
    fireEvent.pointerDown(swatch);
    fireEvent.click(swatch);
    fireEvent.keyDown(swatch, { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: 'Change color' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Color #7dbfb2' })).toHaveFocus();
    expect(screen.getByLabelText('Name')).toHaveValue('PR');
    press('Save');
    await screen.findByLabelText('Value');
    expect(server.definitions).toMatchObject([{ name: 'PR', color: '#7dbfb2' }]);
  });

  it('creates a field for this collection only', async () => {
    await openCreateForm();
    type('Name', 'Branch');
    type('Available in', 'collection');
    press('Save');
    await screen.findByLabelText('Value');
    expect(writes()[0].body).toEqual({ name: 'Branch', icon: 'link', color: null, linkTemplate: null, collectionId: 'col' });
  });

  it('says next to the name that it is already taken', async () => {
    server.failure = { status: 409, message: 'Duplicate' };
    await openCreateForm();
    type('Name', 'PR');
    press('Save');
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('There is already a field with this name.'));
    expect(screen.getByLabelText('Name')).toHaveValue('PR');
    expect(screen.queryByLabelText('Value')).not.toBeInTheDocument();
  });

  it('shows a refused link template next to its input', async () => {
    server.failure = { status: 400, message: 'Validation failed', details: [{ field: 'linkTemplate', message: 'Must contain {value}' }] };
    await openCreateForm();
    type('Name', 'PR');
    type('Link template (optional)', 'https://example.org');
    press('Save');
    await waitFor(() => expect(screen.getByLabelText('Link template (optional)')).toHaveAccessibleDescription('Must contain {value}'));
  });
});

describe('changing or deleting the field itself', () => {
  beforeEach(() => {
    server.definitions = [customField({ linkTemplate: `${PR_URL}{value}` })];
    server.values = [fieldValue({ href: `${PR_URL}649` })];
  });

  it('renames a field and changes its icon and link, but not its scope', async () => {
    await renderPanel();
    press('Edit PR 649');
    press('Edit field');
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('PR'));
    expect(screen.getByRole('button', { name: 'Pull request' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByText('Only this collection')).toBeInTheDocument();
    type('Name', 'Issue');
    press('Issue');
    type('Link template (optional)', 'https://example.org/issues/{value}');
    press('Save');

    expect(await screen.findByRole('link', { name: 'Issue 649' })).toHaveAttribute('href', 'https://example.org/issues/649');
    expect(writes()).toEqual([
      { method: 'PATCH', path: '/custom-fields/field-pr', body: { name: 'Issue', icon: 'issue', color: null, linkTemplate: 'https://example.org/issues/{value}' } },
    ]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit Issue 649' })).toHaveFocus());
  });

  it('removes the color of a field', async () => {
    server.definitions = [customField({ color: '#7dbfb2' })];
    server.values = [fieldValue({ color: '#7dbfb2' })];
    await renderPanel();
    press('Edit PR 649');
    press('Edit field');
    await screen.findByRole('button', { name: 'Color #7dbfb2' });
    press('Remove color');
    expect(screen.getByRole('button', { name: 'Color No color' })).toHaveFocus();
    press('Save');

    await waitFor(() => expect(server.definitions).toMatchObject([{ name: 'PR', color: null }]));
  });

  it('deletes a field only after confirming, then moves focus to Add field', async () => {
    const add = await renderPanel();
    press('Edit PR 649');
    press('Delete field');
    const confirm = screen.getByRole('dialog', { name: 'Delete PR?' });
    expect(confirm).toHaveTextContent('every task');
    expect(within(confirm).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(writes()).toEqual([]);

    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete field' }));
    await waitFor(() => expect(screen.queryByText('649')).not.toBeInTheDocument());
    expect(writes()).toEqual([{ method: 'DELETE', path: '/custom-fields/field-pr', body: {} }]);
    await waitFor(() => expect(add).toHaveFocus());
  });

  it('Escape on the confirmation keeps the field and goes back to the popover', async () => {
    await renderPanel();
    press('Edit PR 649');
    press('Delete field');
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Delete PR?' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete field' })).toHaveFocus();
    expect(screen.getByLabelText('Value')).toHaveValue('649');
    expect(writes()).toEqual([]);
  });

  it('keeps the field and says why when deleting fails', async () => {
    server.failure = { status: 403, message: 'You cannot delete this field' };
    await renderPanel();
    press('Edit PR 649');
    press('Delete field');
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete PR?' })).getByRole('button', { name: 'Delete field' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You cannot delete this field');
    expect(screen.getByRole('link', { name: 'PR 649' })).toBeInTheDocument();
  });
});
