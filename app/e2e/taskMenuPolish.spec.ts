import { mkdir } from 'node:fs/promises';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';
import type { ApiTask } from '../src/types/api';

test.use({ storageState: STORAGE_STATE_PATH });

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shortDay = (d: Date) => {
  const weekday = new Intl.DateTimeFormat('en', { weekday: 'short' }).format(d);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${weekday} ${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
};

test('date picker rows match menu rows, show short days and keep the input quiet', async ({ page, api }) => {
  await api.patch('/preferences', { locale: 'en', timeZone: 'UTC', dateDisplayFormat: 'numeric', dailyView: { style: 'notebook', range: 'week' } });
  const today = new Date();
  const title = `Menu polish ${Date.now()}`;
  const task = await api.post<ApiTask>('/tasks', {
    title, dueDate: isoDay(today), recurrenceRule: { type: 'daily', interval: 1 },
  });
  try {
    await page.goto('/daily/list');
    const row = page.locator('.task-item').filter({ hasText: title });
    await row.getByText(title, { exact: true }).click({ button: 'right' });
    const setDate = page.getByRole('menuitem', { name: 'Set date' });
    const menuRowHeight = (await setDate.boundingBox())!.height;
    await setDate.click();

    const picker = page.locator('.task-date-picker');
    const input = picker.getByLabel('Type a date');
    await expect(input).toBeVisible();
    await expect(input).not.toBeFocused();
    await input.focus();
    const shell = input.locator('xpath=..');
    await expect(shell).toHaveCSS('border-top-width', '0px');
    await expect(input).toHaveCSS('outline-style', 'none');

    const quick = picker.getByRole('button', { name: /^Today/ });
    expect((await quick.boundingBox())!.height).toBe(menuRowHeight);
    await expect(quick).toContainText(shortDay(today));
    await expect(picker.getByRole('button', { name: /^Postpone/ })).toContainText(/\w{3} \d{2}\/\d{2}/);

    await mkdir('dist/screenshots', { recursive: true });
    await page.screenshot({ path: 'dist/screenshots/ui-date-picker-desktop.png' });
  } finally {
    await api.delete(`/tasks/${task.id}`);
  }
});

test('collection submenu stays short and indents nested collections', async ({ page, api }) => {
  const suffix = Date.now().toString(36).slice(-4);
  const ids: string[] = [];
  try {
    for (let i = 0; i < 6; i += 1) {
      const parent = await api.createCollection({ name: `Dest ${suffix} ${i}`, color: '#c9483b' });
      ids.push(parent.id);
      const child = await api.createCollection({ name: `Dest child ${i}`, color: '#c9483b', parentId: parent.id });
      await api.createCollection({ name: `Dest grandchild ${i}`, color: '#c9483b', parentId: child.id });
    }
    const title = `Menu move ${suffix}`;
    const task = await api.createTask({ title, dueDate: isoDay(new Date()) });
    await page.setViewportSize({ width: 1280, height: 500 });
    await page.goto('/daily/list');
    await page.locator('.task-item').filter({ hasText: title }).getByText(title, { exact: true }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Collection', exact: true }).hover();

    const submenu = page.locator('.ui-context-menu-panel').nth(1);
    await expect(submenu).toBeVisible();
    expect((await submenu.boundingBox())!.height).toBeLessThanOrEqual((500 - 16) * 0.8 + 1);

    const parentItem = submenu.getByRole('menuitemradio', { name: `Dest ${suffix} 0`, exact: true });
    const grandchild = submenu.getByRole('menuitemradio', { name: 'Dest grandchild 0', exact: true });
    await parentItem.scrollIntoViewIfNeeded();
    const parentLabel = (await parentItem.locator('.ui-context-menu-item-label').boundingBox())!.x;
    const grandLabel = (await grandchild.locator('.ui-context-menu-item-label').boundingBox())!.x;
    expect(grandLabel - parentLabel).toBeGreaterThanOrEqual(24);
    const dot = grandchild.locator('.ui-context-menu-item-icon span');
    const dotBox = (await dot.boundingBox())!;
    const itemBox = (await grandchild.boundingBox())!;
    expect(dotBox.x).toBeGreaterThanOrEqual(itemBox.x);
    expect(dotBox.width).toBeGreaterThan(5);

    await page.screenshot({ path: 'dist/screenshots/ui-collection-submenu-short.png' });
    await api.delete(`/tasks/${task.id}`);
  } finally {
    for (const id of ids.reverse()) await api.deleteCollection(id).catch(() => undefined);
  }
});
