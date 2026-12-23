import type { Locator, Page } from '@playwright/test';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';
import { chooseView } from './fixtures/view';
import { setGroupBy, uniqueName } from './specs/board/helpers';
import type { ApiCollection, ApiTask } from '../src/api/client';

test.use({ storageState: STORAGE_STATE_PATH });

const SENTENCE = 'pay rent tomorrow !!';

let collection: ApiCollection;

test.beforeEach(async ({ api }) => {
  await api.patch('/preferences', { locale: 'en', timeZone: 'UTC' });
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
