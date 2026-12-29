import { mkdir } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';
import { collectionsSidebar, collectionsTab, collectionsToggle, openCollectionsDrawer } from './fixtures/collectionsSidebar';

test.use({ storageState: STORAGE_STATE_PATH });

const SHOTS = 'dist/screenshots/collections-sidebar';
const STATES = [['expanded', 240], ['collapsed', 48]] as const;

test.beforeAll(() => mkdir(SHOTS, { recursive: true }));

const box = async (locator: Locator) => (await locator.boundingBox())!;

async function setSidebar(page: Page, state: 'expanded' | 'collapsed') {
  const toggle = collectionsToggle(page);
  const expanded = String(state === 'expanded');
  if (await toggle.getAttribute('aria-expanded') !== expanded) await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', expanded);
}

test('starts expanded, toggles in place and stays as left after a reload and on other screens', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Sidebar state', color: '#c9483b' });
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/daily/list');
    const sidebar = collectionsSidebar(page);
    const toggle = collectionsToggle(page);
    await expect(sidebar.getByRole('heading', { name: 'Collections' })).toBeVisible();
    expect((await box(sidebar)).width).toBe(240);
    const icon = await box(toggle.locator('svg'));

    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
    expect((await box(sidebar)).width).toBe(48);
    expect(await box(toggle.locator('svg'))).toEqual(icon);

    await page.reload();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('link', { name: 'Habits', exact: true }).click();
    await expect(page).toHaveURL(/\/habits$/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');

    const dot = sidebar.getByRole('link', { name: collection.name });
    await expect(dot).toHaveAttribute('title', collection.name);
    await dot.click();
    await expect(page).toHaveURL(new RegExp(`/collection/${collection.id}$`));
    await expect(dot).toHaveAttribute('aria-current', 'page');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await page.locator('body').press('g');
    await page.keyboard.press('c');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(sidebar.getByRole('link', { name: collection.name })).toHaveText(collection.name);
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('the rail shares the open branches of the tree, and the keyboard alone reaches a nested collection', async ({ page, api }) => {
  const parent = await api.createCollection({ name: 'Rail parent', color: '#c9483b' });
  try {
    const child = await api.createCollection({ name: 'Rail child', color: '#65788a', parentId: parent.id });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/daily/list');
    const sidebar = collectionsSidebar(page);
    const dot = sidebar.getByRole('link', { name: 'Rail child' });
    const collapse = sidebar.getByRole('button', { name: 'Collapse Rail parent' });
    const caretInTree = await box(collapse);
    await collapse.click();
    await expect(dot).toBeHidden();
    await setSidebar(page, 'collapsed');
    await expect(sidebar.getByRole('link', { name: 'Rail parent' })).toBeVisible();
    await expect(dot).toBeHidden();

    const expand = sidebar.getByRole('button', { name: 'Expand Rail parent' });
    expect((await box(expand)).x).toBe(caretInTree.x);
    await expect(expand).toHaveCSS('opacity', '0');
    await sidebar.getByRole('link', { name: 'Rail parent' }).hover();
    await expect(expand).toHaveCSS('opacity', '1');
    await expand.focus();
    await page.keyboard.press('Enter');
    await expect(collapse).toBeFocused();
    await expect(dot).toBeVisible();
    await setSidebar(page, 'expanded');
    await expect(dot).toBeVisible();
    await setSidebar(page, 'collapsed');

    await sidebar.getByRole('link', { name: 'Rail parent' }).focus();
    await page.keyboard.press('Tab');
    await expect(dot).toBeFocused();
    await expect(dot).not.toHaveCSS('outline-style', 'none');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/collection/${child.id}$`));
  } finally {
    await api.deleteCollection(parent.id);
  }
});

test('covers nothing on any screen, in either state and both page widths', async ({ page, api }) => {
  test.setTimeout(240_000);
  const collection = await api.createCollection({ name: 'Sidebar layout', color: '#c9483b' });
  const column = page.locator('.page-container');
  const routes = ['/daily/list', '/daily/columns', '/inbox', '/habits', `/collection/${collection.id}`, '/collections', '/settings/general', '/help'];
  try {
    for (const fullWidth of [false, true]) {
      await api.patch('/preferences', { fullWidth });
      for (const route of routes) {
        await page.goto(route);
        for (const width of [1440, 1280, 768]) {
          await page.setViewportSize({ width, height: 900 });
          await expect(column.getByRole('heading').first()).toBeVisible();
          for (const [state, sidebarWidth] of STATES) {
            await setSidebar(page, state);
            const label = `${route} ${state} at ${width}px, full width ${fullWidth}`;
            await expect(async () => {
              const bounds = await column.evaluate((el) => {
                const { left, right } = el.getBoundingClientRect();
                const main = el.parentElement!;
                return { left, right, overflows: main.scrollWidth > main.clientWidth };
              });
              expect(bounds.left, label).toBeGreaterThanOrEqual(sidebarWidth + 24);
              expect(bounds.right, label).toBeLessThanOrEqual(width - 24);
              expect(bounds.overflows, label).toBe(false);
              if (fullWidth) expect(bounds.left, label).toBe(sidebarWidth + 24);
            }).toPass({ timeout: 5_000 });
          }
        }
      }
    }
  } finally {
    await api.patch('/preferences', { fullWidth: false });
    await api.deleteCollection(collection.id);
  }
});

test('the board, split panes and task details fit beside it at 768px and 1280px', async ({ page, api }) => {
  test.setTimeout(120_000);
  const collection = await api.createCollection({ name: 'Sidebar board', color: '#c9483b' });
  const other = await api.createCollection({ name: 'Sidebar pane', color: '#65788a' });
  try {
    const task = await api.createTask({ title: 'Plan the sidebar', collectionId: collection.id });
    await api.patch('/preferences', { boardViewModes: { [collection.id]: { layout: 'columns', style: 'cards' } } });
    const sidebar = collectionsSidebar(page);
    const board = page.getByTestId('board-view').first();
    const details = page.locator('.detail-panel');
    for (const fullWidth of [false, true]) {
      await api.patch('/preferences', { fullWidth });
      for (const width of [768, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/collection/${collection.id}`);
        await expect(board).toBeVisible();
        for (const [state, sidebarWidth] of STATES) {
          const label = `${state} at ${width}px, full width ${fullWidth}`;
          const shot = `${state}-${width}${fullWidth ? '-full' : ''}`;
          await setSidebar(page, state);
          const area = await box(board);
          expect(area.x, label).toBeGreaterThanOrEqual(sidebarWidth);
          expect(area.x + area.width, label).toBeLessThanOrEqual(width);
          await page.screenshot({ path: `${SHOTS}/board-${shot}.png` });

          await board.getByText(task.title, { exact: true }).dblclick();
          await expect(async () => {
            const panel = await box(details);
            expect(panel.x, label).toBeGreaterThanOrEqual(sidebarWidth);
            expect(panel.x + panel.width, label).toBeLessThanOrEqual(width);
          }).toPass({ timeout: 5_000 });
          await page.screenshot({ path: `${SHOTS}/details-${shot}.png` });
          await page.keyboard.press('Escape');
          await expect(details).toHaveCount(0);
          await expect(collectionsToggle(page)).toHaveAttribute('aria-expanded', String(state === 'expanded'));
        }

        await setSidebar(page, 'expanded');
        await sidebar.getByRole('link', { name: other.name }).click({ button: 'right' });
        await page.getByRole('menuitem', { name: 'Split vertically' }).click();
        const panes = page.locator('.collections-split-pane');
        await expect(panes).toHaveCount(2);
        for (const [state, sidebarWidth] of STATES) {
          await setSidebar(page, state);
          const [first, second] = [await box(panes.nth(0)), await box(panes.nth(1))];
          const label = `split ${state} at ${width}px, full width ${fullWidth}`;
          expect(first.x, label).toBeGreaterThanOrEqual(sidebarWidth);
          expect(second.x, label).toBeGreaterThanOrEqual(first.x + first.width);
          expect(second.x + second.width, label).toBeLessThanOrEqual(width);
          for (const pane of [0, 1]) {
            expect((await box(panes.nth(pane).locator('.page-header-title'))).width, `${label}, title ${pane}`).toBeGreaterThanOrEqual(96);
          }
          await page.screenshot({ path: `${SHOTS}/split-${state}-${width}${fullWidth ? '-full' : ''}.png` });
        }
        await setSidebar(page, 'expanded');
      }
    }
  } finally {
    await api.patch('/preferences', { fullWidth: false });
    await api.deleteCollection(collection.id);
    await api.deleteCollection(other.id);
  }
});

test('in Full width collapsing gives the space to the board and keeps its scroll', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Sidebar scroll', color: '#c9483b' });
  try {
    await api.createTask({ title: 'Hold the place', collectionId: collection.id });
    await api.patch('/preferences', { fullWidth: true, boardViewModes: { [collection.id]: { layout: 'columns', style: 'cards' } } });
    await page.setViewportSize({ width: 1000, height: 700 });
    await page.goto(`/collection/${collection.id}`);
    const board = page.getByTestId('board-view');
    await expect(board).toBeVisible();
    await board.evaluate((el) => { el.scrollLeft = 60; });
    const state = () => board.evaluate((el) => {
      const { left, right } = el.getBoundingClientRect();
      return { left, right, scroll: el.scrollLeft };
    });
    const before = await state();
    await setSidebar(page, 'collapsed');
    expect(await state()).toEqual({ ...before, left: before.left - 192 });
    await setSidebar(page, 'expanded');
    expect(await state()).toEqual(before);
  } finally {
    await api.patch('/preferences', { fullWidth: false });
    await api.deleteCollection(collection.id);
  }
});

test('the wordmark stays whole at every bar width and style', async ({ page, api }) => {
  try {
    for (const navStyle of ['icon-left', 'text', 'icon-top']) {
      for (const fullWidth of [false, true]) {
        await api.patch('/preferences', { navStyle, fullWidth });
        await page.setViewportSize({ width: 641, height: 700 });
        await page.goto('/daily/list');
        await expect(page.locator(`.topbar[data-nav-style="${navStyle}"]`)).toBeVisible();
        for (const width of [641, 700, 768, 800, 850, 900, 1280]) {
          await page.setViewportSize({ width, height: 700 });
          const label = `${navStyle} at ${width}px, full width ${fullWidth}`;
          const wordmark = page.locator('.topbar-brand-name');
          const actions = await box(page.locator('.topbar-actions'));
          expect((await box(wordmark)).x, label).toBeGreaterThanOrEqual(24);
          expect(actions.x + actions.width, label).toBeLessThanOrEqual(width);
          expect(await wordmark.evaluate((el) => el.scrollWidth <= el.clientWidth), label).toBe(true);
        }
      }
    }
  } finally {
    await api.patch('/preferences', { navStyle: 'icon-left', fullWidth: false });
  }
});

test('Back during a rename keeps the sidebar, and leaving the field saves the name', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Sidebar draft', color: '#c9483b' });
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/daily/list');
    await page.getByRole('link', { name: 'Inbox', exact: true }).click();
    await expect(page).toHaveURL(/\/inbox$/);
    const sidebar = collectionsSidebar(page);
    await sidebar.getByRole('link', { name: collection.name }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    const field = sidebar.getByRole('textbox', { name: 'Collection name…' });
    await field.fill('Sidebar draft kept');
    await page.goBack();
    await expect(page).toHaveURL(/\/daily\/list$/);
    await expect(field).toHaveValue('Sidebar draft kept');
    await page.getByRole('heading', { level: 1 }).click();
    await expect(sidebar.getByRole('link', { name: 'Sidebar draft kept' })).toBeVisible();
    await expect.poll(async () => (await api.fetchCollectionView(collection.id)).collection.name).toBe('Sidebar draft kept');
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('on a phone the Collections tab opens the drawer over any screen', async ({ page, api }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const collection = await api.createCollection({ name: 'Drawer target', color: '#c9483b' });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [name, route] of [['daily', '/daily/list'], ['inbox', '/inbox'], ['habits', '/habits'], ['settings', '/settings/general']]) {
      await page.goto(route);
      const title = page.getByRole('heading', { level: 1 });
      await expect(title).toBeVisible();
      expect((await box(title)).x, name).toBe(24);
      await expect(collectionsSidebar(page)).toHaveCount(0);
      const drawer = await openCollectionsDrawer(page);
      await expect(page).toHaveURL(new RegExp(`${route}$`));
      await expect(drawer).toHaveRole('dialog');
      await expect(drawer).toBeFocused();
      expect(await box(drawer)).toEqual({ x: 0, y: 0, width: 280, height: 844 });
      await page.screenshot({ path: `${SHOTS}/drawer-${name}-390.png` });
      await drawer.getByRole('link', { name: collection.name }).click();
      await expect(page).toHaveURL(new RegExp(`/collection/${collection.id}$`));
      await expect(page.getByRole('heading', { name: collection.name })).toBeVisible();
      await expect(drawer).toHaveCount(0);
      await expect(collectionsTab(page)).toHaveAttribute('aria-current', 'page');
    }
    await page.screenshot({ path: `${SHOTS}/collection-390.png` });
    expect(errors).toEqual([]);
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('the drawer covers the bottom bar and gives focus back to the tab', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/daily/list');
  const drawer = await openCollectionsDrawer(page);
  const close = drawer.getByRole('button', { name: 'Close' });
  const closeBox = await box(close);
  expect([closeBox.width, closeBox.height]).toEqual([44, 44]);
  expect(await page.evaluate(() => document.elementFromPoint(100, 820)?.closest('#collections-sidebar') !== null)).toBe(true);
  expect(await page.evaluate(() => document.elementFromPoint(350, 820)?.className)).toBe('collections-sidebar-scrim');
  await close.click();
  await expect(drawer).toHaveCount(0);
  await expect(collectionsTab(page)).toBeFocused();
  await openCollectionsDrawer(page);
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(collectionsTab(page)).toBeFocused();
  await openCollectionsDrawer(page);
  await page.mouse.click(350, 400);
  await expect(drawer).toHaveCount(0);
});

test('a text selection that ends on the scrim keeps the name field open', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Sidebar selection', color: '#c9483b' });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/daily/list');
    const drawer = await openCollectionsDrawer(page);
    await drawer.getByRole('link', { name: collection.name }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    const field = drawer.getByRole('textbox', { name: 'Collection name…' });
    const { x, y, height } = await box(field);
    await page.mouse.move(x + 4, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(350, y + height / 2, { steps: 5 });
    await page.mouse.up();
    await expect(field).toBeFocused();
    await field.fill('Sidebar selection kept');
    await page.mouse.click(350, 700);
    await expect(drawer).toHaveCount(0);
    await expect.poll(async () => (await api.fetchCollectionView(collection.id)).collection.name).toBe('Sidebar selection kept');
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('Tab never reaches the page behind the phone drawer', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Sidebar focus', color: '#c9483b' });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/daily/list');
    const drawer = await openCollectionsDrawer(page);
    const reachesPage = async (presses: number) => {
      for (let i = 0; i < presses; i++) {
        await page.keyboard.press('Tab');
        if (await page.evaluate(() => Boolean(document.activeElement?.closest('main, .topbar')))) return true;
      }
      return false;
    };
    await drawer.getByRole('button', { name: `Change color for ${collection.name}` }).click();
    await expect(page.locator('.color-picker')).toBeVisible();
    expect(await reachesPage(45)).toBe(false);
    await page.locator('.color-picker').press('Escape');
    await expect(page.locator('.color-picker')).toHaveCount(0);

    await drawer.getByRole('button', { name: `Actions for ${collection.name}` }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const dialog = page.getByRole('dialog', { name: 'Delete collection' });
    await expect(dialog).toBeVisible();
    expect(await reachesPage(6)).toBe(false);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await drawer.getByRole('button', { name: 'Close' }).click();
    await expect(collectionsTab(page)).toBeFocused();
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('stays open when opened while the next page is still loading', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Sidebar pending', color: '#c9483b' });
  let releasePage = () => {};
  const pageHeld = new Promise<void>((resolve) => { releasePage = resolve; });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/pages/HabitsPage.tsx*', async (route) => {
      await pageHeld;
      await route.continue();
    });
    await page.goto('/inbox');
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Habits' }).click();
    await expect(page).toHaveURL(/\/habits$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Inbox' })).toBeVisible();
    const sidebar = await openCollectionsDrawer(page);
    releasePage();
    await expect(page.getByRole('heading', { level: 1, name: 'Inbox', includeHidden: true })).toHaveCount(0);
    await sidebar.getByRole('link', { name: collection.name }).click();
    await expect(page.getByRole('heading', { level: 1, name: collection.name })).toBeVisible();
    await expect(sidebar).toHaveCount(0);
  } finally {
    releasePage();
    await api.deleteCollection(collection.id);
  }
});
