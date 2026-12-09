import { mkdir } from 'node:fs/promises';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';

test.use({ storageState: STORAGE_STATE_PATH });

test('mobile keeps the keyboard closed and remembers the last collection until reload', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Reading list', color: '#c9483b' });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/habits');
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    const collections = nav.getByRole('link', { name: 'Collections' });
    await nav.getByRole('link', { name: 'Inbox' }).click();
    const composer = page.getByRole('textbox', { name: 'New task…' }).first();
    await expect(composer).toBeVisible();
    await expect(composer).not.toBeFocused();
    await collections.click();
    await page.getByRole('link', { name: collection.name }).click();
    await expect(page.getByRole('heading', { name: collection.name })).toBeVisible();
    await expect(composer).not.toBeFocused();
    await composer.click();
    await expect(composer).toBeFocused();
    await nav.getByRole('link', { name: 'Habits' }).click();
    await expect(collections).toHaveAttribute('href', `/collection/${collection.id}`);
    await collections.click();
    await expect(page.getByRole('heading', { name: collection.name })).toBeVisible();
    await expect(composer).not.toBeFocused();
    await nav.getByRole('link', { name: 'Habits' }).click();
    await page.reload();
    await expect(collections).toHaveAttribute('href', '/collections');
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('compact chips, subtasks, and exclusive menus work in a collection', async ({ page, api }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const collection = await api.createCollection({ name: 'Caderno de dezembro', color: '#c9483b' });
  const parentTitle = 'Revisar orçamento';
  const childTitle = 'Conferir recibos';
  try {
    await api.patch('/preferences', { locale: 'pt-BR' });
    const year = new Date().getUTCFullYear();
    const parent = await api.post<{ id: string }>('/tasks', {
      collectionId: collection.id,
      title: parentTitle,
      dueDate: `${year}-11-10`,
      recurrenceRule: { type: 'monthly', interval: 1, dayOfMonth: 10 },
    });
    await api.createTask({ collectionId: collection.id, title: childTitle, parentTaskId: parent.id });
    await page.goto(`/collection/${collection.id}`);
    const parentRow = page.locator(`[data-task-id="${parent.id}"]`);
    await expect(parentRow.locator('.task-item-due-date')).toHaveText('10/11');
    await expect(parentRow.locator('.task-item-repeat')).toHaveText('todo dia 10');
    await expect(parentRow.locator('.task-item-repeat')).toHaveAttribute('title', 'Todo mês, no dia 10');
    const child = page.getByText(childTitle, { exact: true });
    await expect(child).toBeVisible();

    await mkdir('dist/screenshots', { recursive: true });
    for (const [width, height, name] of [[1280, 800, 'desktop'], [390, 844, 'mobile']] as const) {
      await page.setViewportSize({ width, height });
      await parentRow.hover();
      await page.screenshot({ path: `dist/screenshots/ui-collection-${name}.png` });
      const collapse = page.getByRole('button', { name: `Recolher subtarefas de ${parentTitle}` });
      await collapse.press('Enter');
      await expect(child).toHaveCount(0);
      await page.getByRole('button', { name: `Expandir subtarefas de ${parentTitle}` }).click();
      await expect(child).toBeVisible();

      const planner = page.getByRole('button', { name: 'Menu do Planner' });
      const view = page.getByRole('button', { name: 'Visualizar' });
      await planner.click();
      await expect(planner).toHaveAttribute('aria-expanded', 'true');
      await view.press('Enter');
      await expect(planner).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByRole('menu')).toHaveCount(1);
      await page.keyboard.press('Escape');
    }

    await page.goto('/settings/general');
    await expect(page.getByRole('heading', { name: 'Formato de data no Diário' })).toBeVisible();
    const textFormat = page.getByRole('radio', { name: /Nome do mês/ });
    await textFormat.press('Space');
    await expect.poll(async () => (await api.get<{ dateDisplayFormat: string }>('/preferences')).dateDisplayFormat).toBe('text');
    await page.goto(`/collection/${collection.id}`);
    await expect(parentRow.locator('.task-item-due-date')).toHaveText('10 de nov.');
    expect(errors).toEqual([]);
  } finally {
    await api.patch('/preferences', { locale: 'en', dateDisplayFormat: 'numeric' });
    await api.deleteCollection(collection.id);
  }
});

test('habit timeline highlights the whole hovered row and only weekend initials', async ({ page, api }) => {
  await api.patch('/preferences', { locale: 'pt-BR', weekStart: 'sunday' });
  const habit = await api.post<{ id: string }>('/habits', { name: 'Regar as plantas' });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.goto('/habits');
    const head = page.locator('.habit-timeline-header-day');
    await expect(head).toHaveCount(7);
    await expect(head.first().locator('span').first()).toHaveClass(/habit-timeline-header-day-number/);
    const weekends = head.locator('.habit-timeline-header-day-letter.text-danger-text');
    await expect(weekends).toHaveText(['D', 'S']);
    await expect(page.locator('.habit-timeline-weekend-col')).toHaveCount(0);
    const nameRow = page.locator(`.habit-timeline-row-label[data-habit-row="${habit.id}"]`);
    const daysRow = page.locator(`.habit-timeline-row[data-habit-row="${habit.id}"]`);
    const today = daysRow.getByRole('checkbox').last();
    await nameRow.hover();
    await expect(daysRow).toHaveAttribute('data-hovered', 'true');
    const hoverFill = await daysRow.evaluate((row) => getComputedStyle(row).backgroundColor);
    expect(hoverFill).not.toBe('rgba(0, 0, 0, 0)');
    await expect(nameRow).toHaveCSS('background-color', hoverFill);
    await today.hover();
    await expect(nameRow).toHaveAttribute('data-hovered', 'true');
    await today.click();
    await expect(today).toHaveAttribute('aria-checked', 'true');
    await mkdir('dist/screenshots', { recursive: true });
    await page.screenshot({ path: 'dist/screenshots/ui-habits-desktop.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('heading', { name: 'Hábitos' }).hover();
    await expect(nameRow).not.toHaveAttribute('data-hovered');
    await page.screenshot({ path: 'dist/screenshots/ui-habits-mobile.png' });
    expect(errors).toEqual([]);
  } finally {
    await api.delete(`/habits/${habit.id}`);
    await api.patch('/preferences', { locale: 'en' });
  }
});

test('a tall Collection submenu fits the viewport and scrolls as the keyboard moves', async ({ page, api }) => {
  const collections: string[] = [];
  let taskId: string | undefined;
  try {
    for (let index = 1; index <= 20; index++) {
      const collection = await api.createCollection({ name: `Destination ${index}`, color: '#c9483b' });
      collections.push(collection.id);
    }
    const task = await api.createTask({ title: 'Choose a destination' });
    taskId = task.id;
    await page.setViewportSize({ width: 840, height: 420 });
    await page.goto('/inbox');
    await page.getByText(task.title, { exact: true }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Collection', exact: true }).hover();
    const submenu = page.getByRole('menu').filter({ has: page.getByRole('menuitem', { name: 'No collection' }) });
    await expect(submenu).toBeVisible();
    const bounds = (await submenu.boundingBox())!;
    expect(bounds.y).toBeGreaterThanOrEqual(8);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(412);
    expect(await submenu.evaluate((panel) => panel.scrollHeight > panel.clientHeight)).toBe(true);
    for (let index = 0; index < 20; index++) await page.keyboard.press('ArrowDown');
    await expect.poll(() => submenu.evaluate((panel) => panel.scrollTop)).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await expect(submenu).toHaveCount(0);
  } finally {
    if (taskId) await api.delete(`/tasks/${taskId}`);
    for (const id of collections) await api.deleteCollection(id);
  }
});
