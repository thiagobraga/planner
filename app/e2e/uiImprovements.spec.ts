import { mkdir } from 'node:fs/promises';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';
import { openCollectionsSidebar } from './fixtures/collectionsSidebar';

test.use({
  storageState: STORAGE_STATE_PATH,
  launchOptions: {
    ignoreDefaultArgs: ['--hide-scrollbars'],
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {}),
  },
});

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
    const sidebar = await openCollectionsSidebar(page);
    await sidebar.getByRole('link', { name: collection.name }).click();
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

test('a nested Collection submenu shows a scrollbar at its height cap', async ({ page, api }) => {
  test.setTimeout(120_000);
  const collections: string[] = [];
  let taskId: string | undefined;
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    let deepestId = '';
    for (let index = 1; index <= 10; index++) {
      const name = `Destination ${String(index).padStart(2, '0')}`;
      const parent = await api.createCollection({ name, color: '#c9483b' });
      const child = await api.createCollection({ name: `${name} child`, color: '#c9483b', parentId: parent.id });
      const grandchild = await api.createCollection({
        name: `${name} grandchild`, color: '#c9483b', parentId: child.id,
      });
      collections.push(parent.id, child.id, grandchild.id);
      deepestId = grandchild.id;
    }
    const task = await api.createTask({ title: 'Choose a destination' });
    taskId = task.id;
    await mkdir('dist/screenshots', { recursive: true });
    for (const [width, height, name] of [
      [1280, 800, 'desktop'], [840, 420, 'short'], [390, 844, 'mobile'],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto('/inbox');
      await page.getByText(task.title, { exact: true }).click({ button: 'right' });
      await page.getByRole('menuitem', { name: 'Collection', exact: true }).hover();
      const submenu = page.getByRole('menu').filter({ has: page.getByRole('menuitemradio', { name: 'No collection' }) });
      await expect(submenu).toBeVisible();
      await expect(submenu.getByRole('menuitemradio')).toHaveCount(31);
      await expect(submenu.getByRole('menuitemradio').first()).toHaveText('Destination 01');
      await expect(submenu.getByRole('menuitemradio').nth(1)).toHaveText('Destination 01 child');
      await expect(submenu.getByRole('menuitemradio').nth(2)).toHaveText('Destination 01 grandchild');
      await expect(submenu.getByRole('menuitemradio').nth(2).locator('.ui-context-menu-item-content'))
        .toHaveCSS('padding-left', '24px');
      const scroller = submenu.locator('.ui-context-menu-scroll');
      const bounds = (await submenu.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(8);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width - 8);
      expect(bounds.y).toBeGreaterThanOrEqual(8);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(height - 8);
      expect(bounds.height).toBeLessThanOrEqual(420);
      expect(await scroller.evaluate((panel) => panel.scrollHeight > panel.clientHeight)).toBe(true);
      expect(await scroller.evaluate((panel: HTMLElement) => panel.offsetWidth - panel.clientWidth)).toBeGreaterThanOrEqual(8);

      // The pointer is still on the parent item: the thumb must already show.
      await expect.poll(() => scroller.evaluate((panel) =>
        getComputedStyle(panel, '::-webkit-scrollbar-thumb').backgroundColor,
      )).not.toBe('rgba(0, 0, 0, 0)');
      await page.screenshot({ path: `dist/screenshots/ui-collections-scroll-${name}.png` });
      for (let index = 0; index < 30; index++) await page.keyboard.press('ArrowDown');
      await expect.poll(() => scroller.evaluate((panel) => panel.scrollTop)).toBeGreaterThan(0);
      await expect(submenu.getByRole('menuitemradio', { name: 'Destination 10 grandchild' })).toBeVisible();
      await page.screenshot({ path: `dist/screenshots/ui-collections-scroll-${name}-end.png` });
      if (name === 'mobile') {
        const moved = page.waitForResponse((response) =>
          response.url().endsWith(`/tasks/${task.id}/move`) && response.request().method() === 'PATCH');
        await submenu.getByRole('menuitemradio', { name: 'Destination 10 grandchild' }).click();
        expect((await moved).status()).toBe(200);
        await expect.poll(async () =>
          (await api.fetchCollectionView(deepestId)).tasks.some((item) => item.id === task.id),
        ).toBe(true);
      } else {
        await page.keyboard.press('Escape');
        await expect(submenu).toHaveCount(0);
      }
    }
    expect(errors).toEqual([]);
  } finally {
    if (taskId) await api.delete(`/tasks/${taskId}`);
    for (const id of collections.reverse()) await api.deleteCollection(id);
  }
});

test('the date picker is reachable by keyboard and Postpone hides once the draft changes', async ({ page, api }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const today = new Date().toISOString().slice(0, 10);
  const task = await api.post<{ id: string }>('/tasks', {
    title: 'Pay the water bill',
    dueDate: today,
    recurrenceRule: { type: 'daily', interval: 1 },
  });
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/inbox');
    await page.getByText('Pay the water bill', { exact: true }).click({ button: 'right' });
    const setDate = page.getByRole('menuitem', { name: 'Set date', exact: true });
    await setDate.hover();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('textbox', { name: /Type a date/ })).toBeFocused();

    const postpone = page.getByRole('button', { name: 'Postpone' });
    await expect(postpone).toBeVisible();
    await mkdir('dist/screenshots', { recursive: true });
    await page.screenshot({ path: 'dist/screenshots/ui-date-picker-keyboard.png' });

    const picked = await page.locator('.task-date-picker [data-date]:not([aria-pressed="true"])').first().getAttribute('data-date');
    const day = page.locator(`.task-date-picker [data-date="${picked}"]`);
    await day.focus();
    await day.press('Enter');
    await expect(day).toBeFocused();
    await expect(postpone).toHaveCount(0);
    await page.screenshot({ path: 'dist/screenshots/ui-date-picker-dirty.png' });
    expect(errors).toEqual([]);
  } finally {
    await api.delete(`/tasks/${task.id}`);
  }
});

test('a long first-level task menu scrolls inside the viewport and its submenu follows', async ({ page, api }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  const task = await api.createTask({ title: 'Open a long menu' });
  try {
    await mkdir('dist/screenshots', { recursive: true });
    for (const [width, height, name] of [[1280, 220, 'desktop'], [390, 220, 'mobile']] as const) {
      await page.setViewportSize({ width, height });
      await page.goto('/inbox');
      await page.getByText(task.title, { exact: true }).click({ button: 'right' });
      const menu = page.getByRole('menu').first();
      const scroller = menu.locator('.ui-context-menu-scroll');
      const bounds = (await menu.boundingBox())!;
      expect(bounds.y).toBeGreaterThanOrEqual(8);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(height - 8);
      expect(await scroller.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
      expect(await scroller.evaluate((el: HTMLElement) => el.offsetWidth - el.clientWidth)).toBeGreaterThanOrEqual(8);
      await expect(menu.locator('.ui-context-menu-caret')).toBeVisible();

      const parent = menu.getByRole('menuitem', { name: 'Collection', exact: true });
      await parent.hover();
      const submenu = page.getByRole('menu').nth(1);
      await expect(submenu).toBeVisible();
      const before = (await parent.boundingBox())!.y;
      await scroller.evaluate((el) => { el.scrollTop += el.scrollTop > 0 ? -24 : 24; });
      const after = (await parent.boundingBox())!.y;
      expect(after).not.toBe(before);
      const area = (await scroller.boundingBox())!;
      const anchor = Math.min(Math.max(after, area.y), area.y + area.height - 24);
      const subHeight = (await submenu.boundingBox())!.height;
      const expected = Math.max(8, Math.min(anchor - 4, height - 8 - subHeight));
      await expect.poll(async () => Math.round((await submenu.boundingBox())!.y)).toBe(Math.round(expected));
      await page.screenshot({ path: `dist/screenshots/ui-context-menu-first-level-${name}.png` });
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');

      await page.getByText(task.title, { exact: true }).click({ button: 'right' });
      for (let index = 0; index < 30; index++) await page.keyboard.press('ArrowDown');
      await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      await expect(menu.getByRole('menuitem').last()).toBeInViewport();
      await page.screenshot({ path: `dist/screenshots/ui-context-menu-first-level-${name}-end.png` });
      await page.keyboard.press('Escape');
    }
    expect(errors).toEqual([]);
  } finally {
    await api.delete(`/tasks/${task.id}`);
  }
});
