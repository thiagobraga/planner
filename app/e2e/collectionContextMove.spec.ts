import { mkdir } from 'node:fs/promises';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';

test.use({ storageState: STORAGE_STATE_PATH });

test('moves a task with a collection status and its subtask to another collection', async ({ page, api }) => {
  const source = await api.createCollection({ name: 'Move source', color: '#c9483b' });
  const destination = await api.createCollection({ name: 'Move destination', color: '#c9483b' });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  try {
    const [firstOpen] = await api.fetchStatuses(destination.id);
    const status = await api.createStatus(source.id, { name: 'In progress' });
    const task = await api.createTask({ collectionId: source.id, title: 'Move this parent' });
    const child = await api.createTask({ collectionId: source.id, parentTaskId: task.id, title: 'Carry this child' });
    await api.moveTask(task.id, {
      parentTaskId: null,
      statusId: status.id,
      scope: { kind: 'status', collectionId: source.id, statusId: status.id },
      position: Number.MAX_SAFE_INTEGER,
    });

    await page.goto(`/collection/${source.id}`);
    await page.locator(`[data-task-id="${task.id}"]`).getByText(task.title, { exact: true }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Collection', exact: true }).hover();
    await mkdir('dist/screenshots', { recursive: true });
    await page.screenshot({ path: 'dist/screenshots/ui-move-source-desktop.png' });
    const moved = page.waitForResponse((response) =>
      response.url().endsWith(`/tasks/${task.id}/move`) && response.request().method() === 'PATCH');
    await page.getByRole('menuitemradio', { name: destination.name }).click();
    expect((await moved).status()).toBe(200);

    await expect.poll(async () => {
      const view = await api.fetchCollectionView(destination.id);
      return view.tasks.filter((item) => item.id === task.id || item.id === child.id)
        .map((item) => [item.id, item.collectionId, item.statusId]);
    }).toEqual([
      [task.id, destination.id, firstOpen.id],
      [child.id, destination.id, firstOpen.id],
    ]);
    await page.goto(`/collection/${destination.id}`);
    await expect(page.locator(`[data-task-id="${task.id}"]`)).toBeVisible();
    await page.screenshot({ path: 'dist/screenshots/ui-move-destination-desktop.png' });
    expect(errors).toEqual([]);
  } finally {
    await api.deleteCollection(source.id);
    await api.deleteCollection(destination.id);
  }
});

test('files a task from Inbox into a collection through the same move endpoint', async ({ page, api }) => {
  const destination = await api.createCollection({ name: 'File from Inbox', color: '#c9483b' });
  const task = await api.createTask({ title: 'File this task' });

  try {
    await page.goto('/inbox');
    await page.locator(`[data-task-id="${task.id}"]`).getByText(task.title, { exact: true }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Collection', exact: true }).hover();
    const moved = page.waitForResponse((response) =>
      response.url().endsWith(`/tasks/${task.id}/move`) && response.request().method() === 'PATCH');
    await page.getByRole('menuitemradio', { name: destination.name }).click();
    expect((await moved).status()).toBe(200);
    await expect.poll(async () =>
      (await api.fetchCollectionView(destination.id)).tasks.find((item) => item.id === task.id)?.collectionId,
    ).toBe(destination.id);
  } finally {
    await api.deleteCollection(destination.id);
    await api.delete(`/tasks/${task.id}`).catch(() => undefined);
  }
});
