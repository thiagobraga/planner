import type { Locator, Page } from '@playwright/test';
import { expect, STORAGE_STATE_PATH, test, type AuthedApi } from './fixtures/api';
import { chooseView } from './fixtures/view';
import { openCollectionsSidebar } from './fixtures/collectionsSidebar';
import { openBoard, setGroupBy, uniqueName } from './specs/board/helpers';
import type { ApiCollection, ApiTask, LabelSummary } from '../src/types/api';

test.use({ storageState: STORAGE_STATE_PATH });

const SENTENCE = 'pay rent tomorrow !!';

let collection: ApiCollection;

test.beforeEach(async ({ api }) => {
  await api.patch('/preferences', { locale: 'en', timeZone: 'UTC', dateDisplayFormat: 'numeric' });
  collection = await api.createCollection({ name: uniqueName('Surfaces'), color: '#65788a' });
});

test.afterEach(async ({ api }) => {
  await api.deleteCollection(collection.id);
});

function tomorrow(): { iso: string; label: string } {
  const iso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [, month, day] = iso.split('-');
  return { iso, label: `${month}/${day}` };
}

/** Types the sentence, checks what is recognised, and returns the task the server saved. */
async function typeTask(page: Page, field: Locator): Promise<ApiTask> {
  await field.click();
  await page.keyboard.type(SENTENCE);
  await expect(page.locator('mark')).toHaveText(['tomorrow', '!!']);
  await expect(page.getByRole('group', { name: 'Recognized in the text' })).toBeVisible();

  const answer = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith('/api/v1/tasks'));
  await page.keyboard.press('Enter');
  const response = await answer;
  const { iso } = tomorrow();
  expect(response.request().postDataJSON()).toMatchObject({ title: 'pay rent', dueDate: iso, priority: 2 });
  return response.json() as Promise<ApiTask>;
}

const taskRow = (page: Page, { id }: ApiTask) => page.locator(`.task-item[data-task-id="${id}"]`);

async function expectDateAndPriority(row: Locator) {
  await expect(row).toContainText('pay rent');
  await expect(row).toContainText(tomorrow().label);
  await expect(row).toContainText('!2');
}

test('the Inbox saves a typed date and priority', async ({ api, page }) => {
  await page.goto('/inbox');
  const created = await typeTask(page, page.getByRole('textbox', { name: 'New task…' }).first());
  try {
    await expectDateAndPriority(taskRow(page, created));
  } finally {
    await api.delete(`/tasks/${created.id}`);
  }
});

test('a collection list saves a typed date and priority', async ({ page }) => {
  await page.goto(`/collection/${collection.id}`);
  const created = await typeTask(page, page.getByRole('textbox', { name: 'New task…' }).first());
  await expectDateAndPriority(taskRow(page, created));
});

test('a kanban column gives way to a typed priority', async ({ page }) => {
  await page.goto(`/collection/${collection.id}`);
  await chooseView(page, { layout: 'Columns', style: 'Notebook' });
  await setGroupBy(page, 'Priority');
  const column = (priority: number) => page.locator(`[data-column-id="priority:${priority}"]`);
  const created = await typeTask(page, column(3).getByRole('textbox', { name: 'New task…' }));
  await expectDateAndPriority(column(2).locator(`[data-task-id="${created.id}"]`));
  await expect(column(3)).not.toContainText('pay rent');
});

test('the buttons of a new card answer the first click while the icon row is open', async ({ page }) => {
  await openBoard(page, collection.id);
  await setGroupBy(page, 'Priority');
  const column = page.locator('[data-column-id="priority:3"]');
  const field = column.getByRole('textbox', { name: 'Task title' });
  const openCard = async () => {
    await column.getByRole('button', { name: 'New task…', exact: true }).click();
    await field.fill('pay rent tomorrow');
    await expect(column.getByRole('group', { name: 'Recognized in the text' })).toBeVisible();
  };

  await openCard();
  await column.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(field).toHaveCount(0);

  await openCard();
  await column.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(column.getByRole('heading', { name: 'pay rent', exact: true })).toBeVisible();
  await expect(field).toHaveCount(0);
});

test('a subtask saves a typed date and priority', async ({ api, page }) => {
  const parent = await api.createTask({ title: 'move house', collectionId: collection.id });
  await page.goto(`/collection/${collection.id}?task=${parent.id}`);
  const panel = page.getByRole('complementary', { name: 'Task details' });
  await panel.getByRole('button', { name: 'Add task to text' }).click();
  const created = await typeTask(page, panel.getByRole('textbox', { name: 'New task title' }));

  expect(created.parentTaskId).toBe(parent.id);
  await expect(panel.getByRole('button', { name: 'Open pay rent' })).toBeVisible();
  await expectDateAndPriority(taskRow(page, created));
});

test.describe('a collection and a tag that do not exist yet', () => {
  /** Names that can be typed after '@' and '#'. */
  const typedName = (prefix: string) => uniqueName(prefix).replace('-', '_');
  let garden: string;
  let errand: string;

  test.beforeEach(() => {
    garden = typedName('Garden');
    errand = typedName('errand');
  });

  test.afterEach(async ({ api }) => {
    for (const { id } of await collectionsNamed(api, garden)) await api.deleteCollection(id);
    for (const { id } of await labelsNamed(api, errand)) await api.delete(`/labels/${id}`);
  });

  const collectionsNamed = async (api: AuthedApi, name: string) =>
    (await api.get<ApiCollection[]>('/collections')).filter((other) => other.name.toLowerCase() === name.toLowerCase());
  const labelsNamed = async (api: AuthedApi, name: string) =>
    (await api.get<LabelSummary[]>('/labels')).filter((label) => label.name.toLowerCase() === name.toLowerCase());

  const savedTask = async (page: Page): Promise<ApiTask> => {
    const answer = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith('/api/v1/tasks'));
    await page.keyboard.press('Enter');
    return (await answer).json() as Promise<ApiTask>;
  };

  test('are created once with the task, and used by the next one', async ({ api, page }) => {
    const slots = page.getByRole('group', { name: 'Recognized in the text' });
    await page.goto('/collections');
    await openCollectionsSidebar(page);
    await expect(page.getByText(collection.name, { exact: true })).toBeVisible();

    await page.keyboard.press('q');
    await expect(page.getByRole('dialog', { name: 'Quick add task' })).toBeVisible();
    await page.keyboard.type(`buy seeds @${garden} #${errand}`);
    await expect(slots).toContainText(`New collection: ${garden}`);
    await expect(slots).toContainText(`New tag: ${errand}`);
    const first = await savedTask(page);
    await expect(page.getByRole('dialog', { name: 'Quick add task' })).toHaveCount(0);
    await expect(page.getByText(garden, { exact: true })).toBeVisible();

    await page.goto('/inbox');
    await page.getByRole('textbox', { name: 'New task…' }).first().click();
    await page.keyboard.type(`buy pots @${garden.toLowerCase()} #${errand}`);
    await expect(slots).toContainText(`Collection: ${garden}`);
    await expect(slots).not.toContainText('New');
    const second = await savedTask(page);

    const [created, ...copies] = await collectionsNamed(api, garden);
    expect(copies).toEqual([]);
    expect(created).toMatchObject({ name: garden, parentId: null });
    expect(await labelsNamed(api, errand)).toHaveLength(1);
    for (const [{ id }, title] of [[first, 'buy seeds'], [second, 'buy pots']] as const) {
      const { task } = await api.get<{ task: ApiTask }>(`/tasks/${id}`);
      expect(task).toMatchObject({ title, collectionId: created.id });
      expect(task.labels?.map(({ name }) => name)).toEqual([errand]);
    }
  });

  test('stay in the title when they are refused', async ({ api, page }) => {
    await page.goto(`/collection/${collection.id}`);
    await page.getByRole('textbox', { name: 'New task…' }).first().click();
    await page.keyboard.type(`buy seeds @${garden} #${errand}`);
    await page.getByRole('button', { name: 'Remove collection' }).click();
    await page.getByRole('button', { name: `Remove tag ${errand}` }).click();
    const created = await savedTask(page);

    expect(created).toMatchObject({ title: `buy seeds @${garden} #${errand}`, collectionId: collection.id });
    expect(await collectionsNamed(api, garden)).toEqual([]);
    expect(await labelsNamed(api, errand)).toEqual([]);
  });

  test('take an edited task along to the new collection', async ({ api, page }) => {
    const rent = await api.createTask({ title: 'pay rent', collectionId: collection.id });
    await page.goto(`/collection/${collection.id}`);
    await taskRow(page, rent).focus();
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type(` @${garden}`);
    await page.keyboard.press('Enter');
    await expect(taskRow(page, rent)).toHaveCount(0);

    const [created] = await collectionsNamed(api, garden);
    await expect.poll(async () => (await api.get<{ task: ApiTask }>(`/tasks/${rent.id}`)).task)
      .toMatchObject({ title: 'pay rent', collectionId: created.id });
  });
});
