import { test, expect, STORAGE_STATE_PATH } from './fixtures/api';

test.use({ storageState: STORAGE_STATE_PATH });

for (const width of [1440, 390]) {
  test(`Inbox focus, date cue and shared card width at ${width}px`, async ({ page, api }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const inbox = await api.get<{ inboxCollectionId: string }>('/views/inbox');
    await api.patch('/preferences', {
      locale: 'en',
      dateDisplayFormat: 'numeric',
      background: 'beige',
      boardViewModes: { [inbox.inboxCollectionId]: { layout: 'list', style: 'notebook' } },
    });
    const task = await api.createTask({ title: `Calendar width ${width}`, dueDate: '2026-12-08' });
    try {
      await page.goto('/inbox');
      const input = page.getByRole('textbox', { name: 'New task…' }).first();
      await expect(input).toBeVisible();
      await expect(input).not.toBeFocused();
      const row = page.locator(`[data-task-id="${task.id}"]`);
      await expect(row.locator('.task-item-due-date .lucide-calendar')).toBeVisible();
      await input.click();
      await expect(input).toBeFocused();
      await input.blur();
      await page.screenshot({ path: `dist/screenshots/inbox-${width}.png` });

      await page.getByRole('button', { name: 'View', exact: true }).click();
      await page.getByRole('menuitemradio', { name: /Columns/ }).click();
      await page.getByRole('radio', { name: 'Cards', exact: true }).click();
      await page.keyboard.press('Escape');
      const card = page.locator('.board-card').filter({ hasText: task.title });
      await expect(card).toBeVisible();
      expect(Math.round((await card.boundingBox())!.width)).toBe(272);
      await expect(card.locator('.board-card-date-chip')).toHaveText('12/8');
      await page.screenshot({ path: `dist/screenshots/inbox-cards-${width}.png` });
      const board = page.getByTestId('board-view');
      const before = await board.boundingBox();
      await card.getByText(task.title, { exact: true }).dblclick();
      await expect(page.locator('.detail-panel')).toBeVisible();
      expect(await board.boundingBox()).toEqual(before);
      await page.screenshot({ path: `dist/screenshots/card-details-${width}.png` });
      await page.keyboard.press('Escape');
      await expect(page.locator('.detail-panel')).toHaveCount(0);
      await api.patch('/preferences', { dateDisplayFormat: 'text', background: 'dark' });
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await expect(card.locator('.board-card-date-chip')).toHaveText('Dec 8');
      await page.screenshot({ path: `dist/screenshots/inbox-cards-dark-${width}.png` });
      await api.patch('/preferences', { background: 'beige' });
      await page.goto('/daily/columns');
      await page.getByRole('button', { name: 'View', exact: true }).click();
      await page.getByRole('radio', { name: 'Cards', exact: true }).click();
      await page.keyboard.press('Escape');
      const dailyCard = page.locator('.board-card').filter({ hasText: task.title });
      await expect(dailyCard).toBeVisible();
      await dailyCard.scrollIntoViewIfNeeded();
      expect(Math.round((await dailyCard.boundingBox())!.width)).toBe(272);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: `dist/screenshots/daily-cards-${width}.png` });
      const collection = await api.createCollection({ name: `Width check ${width}`, color: '#c9483b' });
      try {
        await api.createTask({ title: task.title, collectionId: collection.id });
        await api.patch('/preferences', {
          boardViewModes: { [collection.id]: { layout: 'columns', style: 'cards' } },
        });
        await page.goto(`/collection/${collection.id}`);
        const collectionCard = page.locator('.board-card').filter({ hasText: task.title });
        await expect(collectionCard).toBeVisible();
        expect(Math.round((await collectionCard.boundingBox())!.width)).toBe(272);
        const collectionBefore = await page.locator('.collections-layout').boundingBox();
        await collectionCard.getByText(task.title, { exact: true }).dblclick();
        await expect(page.locator('.detail-panel')).toBeVisible();
        expect(await page.locator('.collections-layout').boundingBox()).toEqual(collectionBefore);
        await page.keyboard.press('Escape');
        await expect(page.locator('.detail-panel')).toHaveCount(0);
        await page.screenshot({ path: `dist/screenshots/collection-cards-${width}.png` });
        await api.patch('/preferences', { fullWidth: true });
        await page.reload();
        await expect(collectionCard).toBeVisible();
        expect(Math.round((await collectionCard.boundingBox())!.width)).toBe(272);
      } finally {
        await api.deleteCollection(collection.id);
        await api.patch('/preferences', { fullWidth: false });
      }
      expect(errors).toEqual([]);
    } finally {
      await api.delete(`/tasks/${task.id}`).catch(() => {});
      await api.patch('/preferences', {
        background: 'beige',
        fullWidth: false,
        boardViewModes: { [inbox.inboxCollectionId]: { layout: 'list', style: 'notebook' } },
      }).catch(() => {});
    }
  });
}
