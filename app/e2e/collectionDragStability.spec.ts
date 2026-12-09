import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';

test.use({ storageState: STORAGE_STATE_PATH });

test('can move a task between sections near the bottom of a scrolled collection', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Drag across sections', color: '#c9483b' });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    const section = await api.post<{ id: string }>(`/collections/${collection.id}/sections`, { name: 'Next' });
    for (let index = 0; index < 12; index++) {
      await api.createTask({ collectionId: collection.id, title: `Earlier task ${index}`, orderValue: index * 1000 });
    }
    const source = await api.createTask({ collectionId: collection.id, title: 'Move this task', orderValue: 12000 });
    const target = await api.createTask({ collectionId: collection.id, sectionId: section.id, title: 'Existing section task' });

    await page.setViewportSize({ width: 1280, height: 430 });
    await page.goto(`/collection/${collection.id}`);
    const row = page.locator(`[data-task-id="${source.id}"]`);
    const targetRow = page.locator(`[data-task-id="${target.id}"]`);
    await expect(targetRow).toBeVisible();
    await page.locator('.collections-detail-pane').evaluate((pane) => { pane.scrollTop = pane.scrollHeight; });
    const start = (await row.boundingBox())!;
    const end = (await targetRow.boundingBox())!;
    const x = start.x + 100;
    await page.mouse.move(x, start.y + 12);
    await page.mouse.down();
    await page.mouse.move(x, end.y + 4, { steps: 12 });
    await expect(row).toHaveClass(/task-item--departed/);
    expect(await row.evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThan(0);
    await page.mouse.up();

    expect(errors).toEqual([]);
    await expect.poll(async () => (await api.fetchCollectionView(collection.id)).tasks.find((task) => task.id === source.id)?.sectionId).toBe(section.id);
  } finally {
    await api.deleteCollection(collection.id);
  }
});
