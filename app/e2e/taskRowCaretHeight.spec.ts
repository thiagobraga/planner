import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';

test.use({
  storageState: STORAGE_STATE_PATH,
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
});

test('a parent row keeps the 24px rhythm on touch and centers its caret', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Caret height', color: '#c9483b' });
  const parent = await api.createTask({ collectionId: collection.id, title: 'Parent' });
  await api.createTask({ collectionId: collection.id, title: 'Child', parentTaskId: parent.id });
  try {
    await page.goto(`/collection/${collection.id}`);
    const row = page.locator(`[data-task-id="${parent.id}"]`);
    const caret = row.locator('.task-item-subtasks-toggle');
    await expect(caret).toBeVisible();

    const rowBox = (await row.boundingBox())!;
    const caretBox = (await caret.boundingBox())!;
    expect(rowBox.height).toBe(24);
    expect(caretBox.x + caretBox.width).toBeLessThanOrEqual(rowBox.x);
    expect(caretBox.y + caretBox.height / 2).toBeCloseTo(rowBox.y + rowBox.height / 2, 0);
    await page.screenshot({ path: 'dist/screenshots/caret-row-height-390.png' });
  } finally {
    await api.deleteCollection(collection.id).catch(() => undefined);
  }
});
