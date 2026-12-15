import { mkdir } from 'node:fs/promises';
import type { Page } from '@playwright/test';

import type { Preferences } from '../../../src/types/api';

import { dragCard } from '../../fixtures/drag';
import { chooseView } from '../../fixtures/view';
import { card, expect, openBoard, priorityColumn, setGroupBy, STORAGE_STATE_PATH, test, uniqueName } from './helpers';

// Tall enough that a whole column of 11 cards can take a drop below its last card.
test.use({ storageState: STORAGE_STATE_PATH, viewport: { width: 1280, height: 1600 } });

let errors: string[] = [];
let saved: Preferences;
test.beforeEach(async ({ api, page }) => {
  saved = await api.get<Preferences>('/preferences');
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${message.text()} ${message.location().url}`);
  });
});
// Every spec shares one user, so put the views back before judging this run.
test.afterEach(async ({ api }) => {
  const { boardViewModes } = await api.get<Preferences>('/preferences');
  await api.patch('/preferences', {
    boardViewModes: Object.fromEntries(
      Object.keys(boardViewModes).map((id) => [id, saved.boardViewModes[id] ?? { layout: 'list' }]),
    ),
    dailyView: saved.dailyView ?? { style: 'notebook', range: 'week' },
  });
  expect(errors).toEqual([]);
});

async function screenshots(page: Page, name: string): Promise<void> {
  await mkdir('dist/screenshots', { recursive: true });
  for (const [size, width, height] of [['desktop', 1280, 900], ['390', 390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.getByRole('button', { name: 'Load more' }).first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `dist/screenshots/load-more-${name}-${size}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 1600 });
}

const columnsResponse = (page: Page, limit: string) =>
  page.waitForResponse((response) => decodeURIComponent(response.url()).includes(limit) && response.ok());

test('a column pages by 10 and keeps added and dragged cards', async ({ api, page }) => {
  const collection = await api.createCollection({ name: uniqueName('load-more'), color: '#adb9c1' });

  try {
    for (let n = 1; n <= 30; n += 1) await api.createTask({ title: `Card ${n}`, collectionId: collection.id, priority: 4 });
    const urgent = await api.createTask({ title: 'Dragged in', collectionId: collection.id, priority: 1 });

    await openBoard(page, collection.id);
    await setGroupBy(page, 'Priority');
    const column = priorityColumn(page, 4);
    const cards = column.locator('[data-card-id]');
    const count = column.locator('.board-column-count');
    const loadMore = column.getByRole('button', { name: 'Load more' });

    await expect(cards).toHaveCount(10);
    await expect(count).toHaveText('30');
    await loadMore.click();
    await expect(cards).toHaveCount(20);
    await loadMore.click();
    await expect(cards).toHaveCount(30);
    await expect(loadMore).toHaveCount(0);

    await page.reload();
    await expect(cards).toHaveCount(10);

    const afterDrag = columnsResponse(page, 'priority:4=11');
    await dragCard(page, card(page, urgent.id), loadMore);
    await afterDrag;
    await expect(cards).toHaveCount(11);
    await expect(column.getByText('Dragged in', { exact: true })).toBeVisible();
    await expect(count).toHaveText('31');

    const afterAdd = columnsResponse(page, 'priority:4=12');
    await column.getByRole('button', { name: 'New task…' }).click();
    await column.getByRole('textbox', { name: 'Task title' }).fill('Added here');
    await column.getByRole('button', { name: 'Save' }).click();
    await afterAdd;
    await expect(cards).toHaveCount(12);
    await expect(column.getByText('Added here', { exact: true })).toBeVisible();
    await expect(count).toHaveText('32');

    // The server kept both right after the ten, ahead of the twenty held back.
    await page.reload();
    await expect(cards).toHaveCount(10);
    await loadMore.click();
    await expect(cards).toHaveCount(20);
    await expect(column.getByText('Dragged in', { exact: true })).toBeVisible();
    await expect(column.getByText('Added here', { exact: true })).toBeVisible();

    await screenshots(page, 'collection-cards');
    await chooseView(page, { style: 'Notebook' });
    await expect(loadMore).toBeVisible();
    await screenshots(page, 'collection-notebook');
  } finally {
    // An open board would refetch the deleted collection and log a 404.
    await page.close();
    await api.deleteCollection(collection.id);  }
});

for (const board of ['daily', 'inbox'] as const) {
  test(`the ${board} board pages its columns in both styles`, async ({ api, page }) => {
    const dueDate = board === 'daily' ? new Date().toISOString().slice(0, 10) : undefined;
    const created: string[] = [];

    try {
      await api.patch('/preferences', { locale: 'en', timeZone: 'UTC' });
      for (let n = 1; n <= 12; n += 1) {
        created.push((await api.createTask({ title: `${board} card ${n}`, dueDate })).id);
      }

      await page.goto(board === 'daily' ? '/daily/columns' : '/inbox');
      await chooseView(page, board === 'daily' ? { style: 'Cards', range: '1 week' } : { layout: 'Columns', style: 'Cards' });
      const loadMore = page.getByRole('button', { name: 'Load more' }).first();
      const column = page.locator('[data-column-id]').filter({ has: loadMore });
      await expect(column.locator('[data-card-id]')).toHaveCount(10);
      await screenshots(page, `${board}-cards`);

      await chooseView(page, { style: 'Notebook' });
      await expect(loadMore).toBeVisible();
      await screenshots(page, `${board}-notebook`);

      await chooseView(page, { style: 'Cards' });
      const columnId = await column.getAttribute('data-column-id');
      await loadMore.click();
      await expect.poll(() => page.locator(`[data-column-id="${columnId}"] [data-card-id]`).count()).toBeGreaterThanOrEqual(12);
    } finally {
      for (const id of created) await api.delete(`/tasks/${id}`);
    }
  });
}
