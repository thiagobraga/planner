import crypto from 'node:crypto';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';
import { openBoard } from './specs/board/helpers';

test.use({ storageState: STORAGE_STATE_PATH });

const unique = (prefix: string) => `${prefix} ${crypto.randomUUID().slice(0, 6)}`;

test('subtask checkbox stays on the first line when the title wraps', async ({ api, page }) => {
  const collection = await api.createCollection({ name: unique('row-align'), color: '#adb9c1' });
  try {
    await api.seedStatuses(collection.id);
    const parent = await api.createTask({ title: unique('Card'), collectionId: collection.id });
    const longTitle = 'A subtask title long enough to wrap onto a second line inside the details panel row '.repeat(2).trim();
    await api.createTask({ title: longTitle, collectionId: collection.id, parentTaskId: parent.id });
    await page.setViewportSize({ width: 1440, height: 900 });
    await openBoard(page, collection.id);

    await page.locator(`[data-card-id="${parent.id}"] h3`).dblclick();
    const panel = page.getByRole('complementary', { name: 'Task details' });
    await panel.getByRole('radio', { name: 'Only tasks' }).click();

    const row = panel.locator('.detail-row').first();
    const title = row.locator('.detail-row-title');
    const box = row.locator('.detail-check-box');
    const titleBox = await title.boundingBox();
    const checkBox = await box.boundingBox();
    expect(titleBox!.height).toBeGreaterThan(40);
    const checkCenter = checkBox!.y + checkBox!.height / 2;
    expect(checkCenter - titleBox!.y).toBeLessThan(18);
  } finally {
    await api.deleteCollection(collection.id).catch(() => {});
  }
});
