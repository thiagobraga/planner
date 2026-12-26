import type { Page } from '@playwright/test';
import type { ApiTask } from '../src/types/api';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';

test.use({ storageState: STORAGE_STATE_PATH });

const SHOTS = 'dist/screenshots/task-field-editing';

const details = (page: Page) => page.getByRole('complementary', { name: 'Task details' });

async function openMenu(page: Page, taskId: string) {
  await page.locator(`[data-task-id="${taskId}"]`).first().click({ button: 'right' });
  await expect(page.getByRole('menu').first()).toBeVisible();
}

test.beforeEach(async ({ api }) => {
  await api.patch('/preferences', { locale: 'en', timeZone: 'UTC' });
});

test('an edit in the details shows in another tab without a reload', async ({ api, page, context }) => {
  const collection = await api.createCollection({ name: `Field editing ${Date.now()}`, color: '#c9483b' });
  try {
    const task = await api.createTask({ title: 'Paint the fence', collectionId: collection.id });
    const other = await context.newPage();
    await other.goto(`/collection/${collection.id}`);
    const row = other.locator(`[data-task-id="${task.id}"]`).first();
    await expect(row).toBeVisible();

    await page.goto(`/collection/${collection.id}?task=${task.id}`);
    await details(page).getByRole('button', { name: /^Priority/ }).click();
    await page.screenshot({ path: `${SHOTS}/panel-priority.png` });
    await page.getByRole('menuitemradio', { name: 'P1' }).click();
    await expect(details(page).getByRole('button', { name: 'Priority !1' })).toBeFocused();
    await expect(row).toContainText('!1');

    const tag = `fence_${Date.now()}`;
    await details(page).getByRole('button', { name: /^Tags/ }).click();
    await page.getByRole('textbox', { name: 'Search or create a tag' }).fill(tag);
    await page.getByRole('button', { name: `Create tag "${tag}"` }).click();
    await expect(page.getByRole('checkbox', { name: tag })).toBeChecked();
    await page.screenshot({ path: `${SHOTS}/panel-tags.png` });
    await expect(row).toContainText(tag);

    const { labels = [] } = (await api.fetchCollectionView(collection.id)).tasks.find(({ id }) => id === task.id)!;
    for (const { id } of labels) await api.delete(`/labels/${id}`);
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('sending a repeating task to the completion status from the menu leaves the next occurrence', async ({ api, page }) => {
  const collection = await api.createCollection({ name: `Field repeat ${Date.now()}`, color: '#c9483b' });
  try {
    const { completionStatusId, statuses } = await api.fetchCollectionView(collection.id);
    const done = statuses.find(({ id }) => id === completionStatusId)!;
    const dueDate = new Date().toISOString().slice(0, 10);
    const task = await api.post<ApiTask>('/tasks', {
      title: 'Water the plants', collectionId: collection.id, dueDate, recurrenceRule: { type: 'daily', interval: 1 },
    });
    await page.goto(`/collection/${collection.id}`);
    await openMenu(page, task.id);
    await page.getByRole('menuitem', { name: 'Status', exact: true }).click();
    await page.getByRole('menuitemradio', { name: done.name, exact: true }).click();

    await expect.poll(async () => {
      const { tasks } = await api.fetchCollectionView(collection.id);
      return tasks.map((row) => ({ completed: row.isCompleted, today: row.dueDate?.slice(0, 10) === dueDate })).sort((a, b) => Number(a.completed) - Number(b.completed));
    }).toEqual([{ completed: false, today: false }, { completed: true, today: true }]);
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('a status change keeps a subtask under its parent and files a note', async ({ api, page }) => {
  const collection = await api.createCollection({ name: `Field status ${Date.now()}`, color: '#c9483b' });
  try {
    const { statuses, completionStatusId } = await api.fetchCollectionView(collection.id);
    const target = [...statuses].sort((a, b) => a.orderValue - b.orderValue).filter(({ id }) => id !== completionStatusId).at(-1)!;
    const parent = await api.createTask({ title: 'Move house', collectionId: collection.id });
    const children = [];
    for (const title of ['Pack', 'Clean', 'Drive']) children.push(await api.createTask({ title, collectionId: collection.id, parentTaskId: parent.id }));
    const note = await api.post<ApiTask>('/tasks', { title: 'Keys are at the desk', collectionId: collection.id, type: 'note' });

    await page.goto(`/collection/${collection.id}`);
    for (const { id } of [children[0], note]) {
      await openMenu(page, id);
      await page.getByRole('menuitem', { name: 'Status', exact: true }).click();
      await page.getByRole('menuitemradio', { name: target.name, exact: true }).click();
      await expect.poll(async () => (await api.fetchCollectionView(collection.id)).tasks.find((row) => row.id === id)?.statusId).toBe(target.id);
    }

    const under = (await api.fetchCollectionView(collection.id)).tasks
      .filter(({ parentTaskId }) => parentTaskId === parent.id)
      .sort((a, b) => a.orderValue - b.orderValue);
    expect(under.map(({ title }) => title)).toEqual(['Pack', 'Clean', 'Drive']);
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('an edit that cannot be saved goes back with a notice, on a phone too', async ({ api, page }) => {
  const collection = await api.createCollection({ name: `Field failure ${Date.now()}`, color: '#c9483b' });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    const task = await api.createTask({ title: 'Call the bank', collectionId: collection.id, priority: 3 });
    await page.goto(`/collection/${collection.id}?task=${task.id}`);
    const sheet = page.getByRole('dialog', { name: 'Task details' });
    await page.route(`**/api/v1/tasks/${task.id}`, (route) =>
      (route.request().method() === 'PATCH' ? route.fulfill({ status: 500, json: { error: { code: 'HTTP_ERROR', message: 'Unavailable' } } }) : route.fallback()));

    await sheet.getByRole('button', { name: 'Priority !3' }).click();
    await page.screenshot({ path: `${SHOTS}/sheet-priority-390.png` });
    await page.getByRole('menuitemradio', { name: 'P1' }).click();
    await expect(page.getByText('Could not change the priority. The previous one was restored.')).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Priority !3' })).toBeVisible();
  } finally {
    await api.deleteCollection(collection.id);
  }
});
