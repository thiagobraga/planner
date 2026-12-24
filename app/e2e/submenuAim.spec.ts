import type { Page } from '@playwright/test';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';
import type { ApiTask } from '../src/api/client';

test.use({ storageState: STORAGE_STATE_PATH });

async function openSetDate(page: Page, title: string) {
  await page.goto('/daily/list');
  await page.locator('.task-item').filter({ hasText: title }).getByText(title, { exact: true }).click({ button: 'right' });
  const setDate = page.getByRole('menuitem', { name: 'Set date' });
  await setDate.hover();
  const picker = page.locator('.task-date-picker');
  await expect(picker).toBeVisible();
  return { picker, setDate: (await setDate.boundingBox())! };
}

test.beforeEach(async ({ api }) => {
  await api.patch('/preferences', { locale: 'en', timeZone: 'UTC', dailyView: { style: 'notebook', range: 'week' } });
});

test('moving diagonally from Set date to Postpone keeps the date picker and its text', async ({ page, api }) => {
  const title = `Submenu aim ${Date.now()}`;
  const task = await api.post<ApiTask>('/tasks', {
    title, dueDate: new Date().toISOString().slice(0, 10), recurrenceRule: { type: 'daily', interval: 1 },
  });
  try {
    await page.setViewportSize({ width: 1280, height: 1400 });
    const { picker, setDate } = await openSetDate(page, title);
    const input = picker.getByLabel('Type a date');
    await input.fill('next fri');
    await expect(picker.getByText('No date found in that text')).toBeVisible();

    await page.mouse.move(setDate.x + setDate.width * 0.6, setDate.y + setDate.height / 2);
    const postpone = picker.getByRole('button', { name: /^Postpone/ });
    const target = (await postpone.boundingBox())!;
    const collection = (await page.getByRole('menuitem', { name: 'Collection', exact: true }).boundingBox())!;
    expect(target.y).toBeGreaterThan(collection.y);
    await page.mouse.move(target.x + 20, target.y + target.height / 2, { steps: 25 });

    await expect(input).toHaveValue('next fri');
    await expect(postpone).toBeVisible();
  } finally {
    await api.delete(`/tasks/${task.id}`);
  }
});

test('resting on another item switches the submenu', async ({ page, api }) => {
  const title = `Submenu rest ${Date.now()}`;
  const task = await api.createTask({ title, dueDate: new Date().toISOString().slice(0, 10) });
  try {
    const { picker } = await openSetDate(page, title);
    await page.getByRole('menuitem', { name: 'Collection', exact: true }).hover();
    await expect(picker).toHaveCount(0);
    await expect(page.locator('.ui-context-menu-panel')).toHaveCount(2);
  } finally {
    await api.delete(`/tasks/${task.id}`);
  }
});

test('moving straight down to the next item switches at once', async ({ page, api }) => {
  const title = `Submenu down ${Date.now()}`;
  const task = await api.createTask({ title, dueDate: new Date().toISOString().slice(0, 10) });
  try {
    await page.setViewportSize({ width: 1280, height: 1400 });
    const { picker, setDate } = await openSetDate(page, title);
    const next = (await page.getByRole('menuitem', { name: 'Collection', exact: true }).boundingBox())!;
    const x = setDate.x + setDate.width * 0.6;
    await page.mouse.move(x, setDate.y + setDate.height / 2);
    await page.mouse.move(x, next.y + next.height / 2, { steps: 24 });
    expect(await picker.count()).toBe(0);
  } finally {
    await api.delete(`/tasks/${task.id}`);
  }
});

test('context menus fade in, and not when the system asks for less motion', async ({ page, api }) => {
  const title = `Menu fade ${Date.now()}`;
  const task = await api.createTask({ title, dueDate: new Date().toISOString().slice(0, 10) });
  const animations = () => page.evaluate(() =>
    [...document.querySelectorAll('.ui-context-menu-panel, .ui-context-menu-inline-panel')].map((panel) => {
      const style = getComputedStyle(panel);
      return `${style.animationName} ${style.animationDuration} ${style.animationTimingFunction}`;
    }));
  try {
    await openSetDate(page, title);
    expect(await animations()).toEqual(Array(2).fill('context-menu-in 0.2s ease-out'));

    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect((await animations()).map((value) => value.split(' ')[0])).toEqual(['none', 'none']);
  } finally {
    await api.delete(`/tasks/${task.id}`);
  }
});
