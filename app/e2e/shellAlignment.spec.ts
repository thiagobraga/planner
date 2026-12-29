import { mkdir } from 'node:fs/promises';
import type { Locator } from '@playwright/test';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';
import { collectionsSidebar, collectionsToggle, openCollectionsDrawer } from './fixtures/collectionsSidebar';

test.use({ storageState: STORAGE_STATE_PATH });

const CELL = 24;
const SIDEBAR = 10 * CELL;
const SHOTS = 'dist/screenshots/shell-alignment';

const box = async (locator: Locator) => (await locator.boundingBox())!;

async function centerX(locator: Locator) {
  const { x, width } = await box(locator);
  return x + width / 2;
}

test.beforeAll(() => mkdir(SHOTS, { recursive: true }));

test.afterEach(({ api }) => api.patch('/preferences', { navStyle: 'icon-left', fullWidth: false }));

test('the folder starts under the wordmark and the collection dots center on it, expanded or collapsed', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Shell dots', color: '#c9483b' });
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/daily/list');
    const sidebar = collectionsSidebar(page);
    const toggle = collectionsToggle(page);
    const link = sidebar.getByRole('link', { name: collection.name });

    expect((await box(page.locator('.topbar-brand-name'))).x).toBe(CELL);
    expect((await box(toggle.locator('svg'))).x).toBe(CELL);
    const row = sidebar.locator('.collections-index-row').filter({ hasText: collection.name });
    const folderCenter = await centerX(toggle.locator('svg'));
    expect(await centerX(row.locator('.collections-index-dot > span'))).toBe(folderCenter);
    expect((await box(row)).x, 'the row tint leaves room before the dot').toBe(CELL - 8);
    expect((await box(link)).x).toBe((await box(sidebar.getByRole('heading', { name: 'Collections' }))).x);

    await sidebar.getByRole('button', { name: 'Add collection' }).click();
    expect(await centerX(sidebar.locator('.collections-index-input-row > span'))).toBe(folderCenter);
    await page.keyboard.press('Escape');

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect((await box(toggle.locator('svg'))).x).toBe(CELL);
    expect(await centerX(link.locator('span'))).toBe(folderCenter);
    await page.screenshot({ path: `${SHOTS}/collapsed-1280.png` });
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('the tint of the open collection is centered on its dot in the collapsed sidebar, scrolling or not', async ({ page, api }) => {
  const collections = [];
  for (let index = 1; index <= 12; index++) {
    collections.push(await api.createCollection({ name: `Shell rail ${index}`, color: '#c9483b' }));
  }
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/collection/${collections[0].id}`);
    await collectionsToggle(page).click();
    const link = collectionsSidebar(page).getByRole('link', { name: collections[0].name, exact: true });
    await expect(link).toHaveAttribute('aria-current', 'page');
    for (const height of [800, 300]) {
      await page.setViewportSize({ width: 1280, height });
      const tint = await box(link);
      const dot = await box(link.locator('span'));
      expect(dot.x - tint.x, `room before the dot at ${height}px`).toBe(12.5);
      expect(tint.x + tint.width - dot.x - dot.width, `room after the dot at ${height}px`).toBe(12.5);
    }
  } finally {
    for (const { id } of collections) await api.deleteCollection(id);
  }
});

test('the sidebar has no line against the content and the phone drawer keeps its edge', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/daily/list');
  await expect(collectionsSidebar(page)).toHaveCSS('border-inline-end-width', '0px');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(await openCollectionsDrawer(page)).toHaveCSS('border-inline-end-width', '1px');
});

test('the tabs start where the content starts and the wordmark fills the sidebar width', async ({ page, api }) => {
  for (const navStyle of ['icon-left', 'text', 'icon-top']) {
    for (const fullWidth of [false, true]) {
      await api.patch('/preferences', { navStyle, fullWidth });
      await page.goto('/daily/list');
      await expect(page.locator(`.topbar[data-nav-style="${navStyle}"]`)).toBeVisible();
      for (const width of [641, 768, 1000, 1280, 1920]) {
        await page.setViewportSize({ width, height: 800 });
        const label = `${navStyle} at ${width}px, full width ${fullWidth}`;
        const content = await box(page.locator('.page-container'));
        const nav = await box(page.locator('.topbar-nav'));
        const actions = await box(page.locator('.topbar-actions'));
        expect(nav.x, label).toBeCloseTo(content.x, 0);
        expect((await box(page.locator('.topbar-brand'))).x, label).toBe(CELL);
        if (fullWidth) expect(nav.x - CELL, label).toBe(SIDEBAR);
        expect(actions.x, label).toBeGreaterThanOrEqual(nav.x + nav.width);
        expect(actions.x + actions.width, label).toBeCloseTo(content.x + content.width, 0);
      }
    }
  }
});

test('collapsing the sidebar does not move the tabs', async ({ page, api }) => {
  await api.patch('/preferences', { fullWidth: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/daily/list');
  const nav = page.locator('.topbar-nav');
  const before = await box(nav);
  await collectionsToggle(page).click();
  await expect(collectionsToggle(page)).toHaveAttribute('aria-expanded', 'false');
  expect(await box(nav)).toEqual(before);
});

test('the toolbar follows the title on every page that has one', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Shell toolbar', color: '#c9483b' });
  try {
    await page.setViewportSize({ width: 1440, height: 800 });
    for (const fullWidth of [false, true]) {
      await api.patch('/preferences', { fullWidth });
      for (const route of ['/daily/list', '/daily/columns', '/inbox', '/habits', `/collection/${collection.id}`]) {
        await page.goto(route);
        const title = await box(page.locator('.page-header-title'));
        const toolbar = await box(page.locator('.page-toolbar'));
        expect(toolbar.x - (title.x + title.width), `${route}, full width ${fullWidth}`).toBeCloseTo(CELL, 0);
      }
    }
    const longName = 'A collection name that is far too long to leave any room beside it on the title row of a page';
    await api.patch(`/collections/${collection.id}`, { name: longName });
    await api.patch('/preferences', { fullWidth: false });
    await page.setViewportSize({ width: 768, height: 800 });
    await page.goto(`/collection/${collection.id}`);
    const content = await box(page.locator('.page-container'));
    const toolbar = await box(page.locator('.page-toolbar'));
    expect(toolbar.x + toolbar.width).toBeLessThanOrEqual(content.x + content.width);
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('board columns land on the dot grid for days and statuses, notebook and cards', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Shell board', color: '#c9483b' });
  try {
    await api.createTask({ title: 'Measure the columns', collectionId: collection.id });
    await page.setViewportSize({ width: 1440, height: 800 });
    for (const style of ['notebook', 'cards']) {
      await api.patch('/preferences', {
        fullWidth: true,
        boardViewModes: { [collection.id]: { layout: 'columns', style } },
      });
      for (const route of ['/daily/columns', `/collection/${collection.id}`]) {
        await page.goto(route);
        const columns = page.locator('.board-column');
        await expect(columns.nth(1)).toBeVisible();
        const origin = (await box(page.locator('.page-container'))).x;
        for (const column of await columns.all()) {
          const { x, width } = await box(column);
          expect(width, `${route} ${style}`).toBe(11 * CELL);
          expect(Math.abs((x - origin) % CELL), `${route} ${style}`).toBe(0);
        }
        await page.screenshot({ path: `${SHOTS}/${route.startsWith('/daily') ? 'daily' : 'collection'}-${style}-1440.png` });
      }
    }
  } finally {
    await api.deleteCollection(collection.id);
  }
});
