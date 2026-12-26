import crypto from 'node:crypto';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';
import type { TaskDocumentDto } from '../src/contracts/document';

test.use({ storageState: STORAGE_STATE_PATH });

const unique = (prefix: string) => `${prefix} ${crypto.randomUUID().slice(0, 6)}`;

test('expands the panel to the task page without losing words not saved yet, and Back returns to the list', async ({ api, page }) => {
  const task = await api.createTask({ title: unique('Expand me') });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/inbox?task=${task.id}`);
    const panel = page.getByRole('complementary', { name: 'Task details' });
    await panel.getByRole('textbox', { name: 'Description' }).click();
    await page.keyboard.type('Typed in the panel');
    await panel.getByRole('button', { name: 'Open full page' }).click();

    await expect(page).toHaveURL(new RegExp(`/task/${task.id}$`));
    await expect(page.getByRole('heading', { level: 1, name: task.title })).toBeAttached();
    const editor = page.getByRole('textbox', { name: 'Description' });
    await expect(editor).toContainText('Typed in the panel');
    await editor.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' and on the page');
    await expect(page.getByRole('status').filter({ hasText: 'Unsaved changes' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
    await expect.poll(async () => JSON.stringify((await api.get<TaskDocumentDto>(`/tasks/${task.id}/document`)).content)).toContain('Typed in the panel and on the page');

    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/inbox\\?task=${task.id}$`));
    await expect(panel.getByRole('textbox', { name: 'Description' })).toContainText('Typed in the panel and on the page');
  } finally {
    await api.delete(`/tasks/${task.id}`).catch(() => {});
  }
});

test('opens the task page from the row menu', async ({ api, page }) => {
  const task = await api.createTask({ title: unique('Menu page') });
  try {
    await page.goto('/inbox');
    await page.locator(`[data-task-id="${task.id}"]`).getByText(task.title).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Open full page' }).click();
    await expect(page).toHaveURL(new RegExp(`/task/${task.id}$`));
  } finally {
    await api.delete(`/tasks/${task.id}`).catch(() => {});
  }
});
