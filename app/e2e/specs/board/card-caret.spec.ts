import { mkdir } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import type { ApiTask } from '../../../src/api/client';
import { chooseView } from '../../fixtures/view';
import { dragCard } from '../../fixtures/drag';
import { card, expect, moveToStatus, openBoard, statusColumn, STORAGE_STATE_PATH, test, uniqueName } from './helpers';

test.use({ storageState: STORAGE_STATE_PATH });

const caret = (scope: Locator, title: string) => scope.getByRole('button', { name: new RegExp(`(Expand|Collapse) subtasks of ${title}`) });
const panel = (page: Page) => page.getByRole('complementary', { name: 'Task details' });

async function expectClosed(scope: Locator, title: string, count: string) {
  await expect(caret(scope, title)).toHaveAttribute('aria-expanded', 'false');
  await expect(scope.getByText(count, { exact: true })).toBeVisible();
  await expect(scope.locator('[data-subtask-id]')).toHaveCount(0);
}

async function expectOpen(scope: Locator, title: string, rows: number) {
  await expect(caret(scope, title)).toHaveAttribute('aria-expanded', 'true');
  await expect(scope.locator('[data-subtask-id]')).toHaveCount(rows);
}

test('a card keeps its subtasks behind a caret on the collection and Daily boards', async ({ api, page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await api.patch('/preferences', { locale: 'en', timeZone: 'UTC', hideCompletedTasks: false, dailyView: { style: 'notebook', range: 'week' } });
  const today = new Date().toISOString().slice(0, 10);
  const collection = await api.createCollection({ name: uniqueName('card-caret'), color: '#adb9c1' });

  try {
    const [backlog, doing] = await api.seedStatuses(collection.id);
    const title = uniqueName('Plan');
    const parent = await api.post<ApiTask>('/tasks', { title, collectionId: collection.id, dueDate: today, description: 'Short note on the plan' });
    // Dated subtasks, so Daily loads them and its card has rows to open.
    const draft = await api.createTask({ title: 'Draft the steps', collectionId: collection.id, parentTaskId: parent.id, dueDate: today });
    const review = await api.createTask({ title: 'Review the steps', collectionId: collection.id, parentTaskId: parent.id, dueDate: today });
    await api.post(`/tasks/${draft.id}/complete`, {});
    await moveToStatus(api, parent, backlog);

    await page.setViewportSize({ width: 1440, height: 900 });
    await openBoard(page, collection.id);
    const board = card(page, parent.id);
    await expectClosed(board, title, '1 of 2');
    await expect(board.getByText('Short note on the plan')).toBeVisible();
    await mkdir('dist/screenshots', { recursive: true });
    await page.screenshot({ path: 'dist/screenshots/card-caret-closed-desktop.png' });

    await caret(board, title).click();
    await expectOpen(board, title, 2);
    await page.screenshot({ path: 'dist/screenshots/card-caret-open-desktop.png' });

    await board.locator(`[data-subtask-id="${review.id}"]`).getByRole('button', { name: 'Complete task' }).click();
    await expect(board.getByText('2 of 2', { exact: true })).toBeVisible();

    await caret(board, title).focus();
    await page.keyboard.press('Enter');
    await expectClosed(board, title, '2 of 2');

    // Another client reopens a subtask: the closed card's count follows the sync.
    await api.post(`/tasks/${review.id}/reopen`, {});
    await expect(board.getByText('1 of 2', { exact: true })).toBeVisible();

    await page.keyboard.press('Space');
    await expectOpen(board, title, 2);
    await dragCard(page, board.locator('h3'), statusColumn(page, doing.id).locator('.board-column-cards'));
    const moved = statusColumn(page, doing.id).locator(`[data-card-id="${parent.id}"]`);
    await expectOpen(moved, title, 2);
    await expect(panel(page)).toHaveCount(0);

    await page.goto('/daily/columns');
    await chooseView(page, { style: 'Cards', range: '1 week' });
    await expect(page.getByTestId('daily-week-board')).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    const daily = page.locator(`[data-column-id="day:${today}"] [data-card-id="${parent.id}"]`);
    await daily.scrollIntoViewIfNeeded();
    await expectClosed(daily, title, '1 of 2');
    await expect(daily.getByText('Short note on the plan')).toBeVisible();
    await page.screenshot({ path: 'dist/screenshots/card-caret-closed-mobile.png' });

    await caret(daily, title).click();
    await expectOpen(daily, title, 2);
    await page.screenshot({ path: 'dist/screenshots/card-caret-open-mobile.png' });
    await caret(daily, title).click();
    await expectClosed(daily, title, '1 of 2');
    await expect(panel(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await api.deleteCollection(collection.id);
  }
});
