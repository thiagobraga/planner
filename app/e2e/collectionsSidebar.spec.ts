import { mkdir } from 'node:fs/promises';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';
import { collectionsSidebar, openCollectionsSidebar } from './fixtures/collectionsSidebar';

test.use({ storageState: STORAGE_STATE_PATH });

const SCREENS = [
  ['Daily', '/daily/list'],
  ['Inbox', '/inbox'],
  ['Habits', '/habits'],
  ['Settings', '/settings/general'],
] as const;

for (const [width, height, role] of [[1280, 800, 'region'], [390, 844, 'dialog']] as const) {
  test(`opens a collection from any screen at ${width}px without moving the page`, async ({ page, api }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const collection = await api.createCollection({ name: `Sidebar target ${width}`, color: '#c9483b' });
    try {
      await page.setViewportSize({ width, height });
      await mkdir('dist/screenshots', { recursive: true });
      for (const [name, route] of SCREENS) {
        await page.goto(route);
        const title = page.getByRole('heading', { level: 1 });
        await expect(title).toBeVisible();
        const column = page.locator('.page-container');
        const before = [(await column.boundingBox())!, (await title.boundingBox())!];
        const sidebar = await openCollectionsSidebar(page);
        await expect(sidebar).toHaveRole(role);
        await expect(sidebar).toBeFocused();
        expect([await column.boundingBox(), await title.boundingBox()]).toEqual(before);

        const box = (await sidebar.boundingBox())!;
        expect(box.x).toBe(0);
        if (role === 'region') {
          const bar = (await page.locator('.topbar').boundingBox())!;
          expect(box.width).toBe(240);
          expect(box.y).toBe(bar.y + bar.height);
          expect(box.x + box.width).toBeLessThanOrEqual(before[0].x);
        } else {
          expect(box).toEqual({ x: 0, y: 0, width: 280, height });
        }
        await page.screenshot({ path: `dist/screenshots/collections-sidebar-${name.toLowerCase()}-${width}.png` });

        await sidebar.getByRole('link', { name: collection.name }).click();
        await expect(page).toHaveURL(new RegExp(`/collection/${collection.id}$`));
        await expect(page.getByRole('heading', { name: collection.name })).toBeVisible();
        await expect(sidebar).toHaveCount(0);
      }
      expect(errors).toEqual([]);
    } finally {
      await api.deleteCollection(collection.id);
    }
  });
}

test('the wordmark stays whole and clear of the toggle at every bar width and style', async ({ page, api }) => {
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
          const bar = (await page.locator('.topbar').boundingBox())!;
          const toggle = (await page.getByRole('button', { name: 'Collections sidebar' }).boundingBox())!;
          const wordmark = (await page.locator('.topbar-brand-name').boundingBox())!;
          const actions = (await page.locator('.topbar-actions').boundingBox())!;
          expect(toggle.x + toggle.width, label).toBeLessThanOrEqual(wordmark.x);
          expect(Math.abs(toggle.y + toggle.height / 2 - wordmark.y - wordmark.height / 2), label).toBeLessThanOrEqual(1);
          expect(toggle.y, label).toBeGreaterThanOrEqual(bar.y);
          expect(actions.x + actions.width, label).toBeLessThanOrEqual(width);
          expect(await page.locator('.topbar-brand-name').evaluate((el) => el.scrollWidth <= el.clientWidth), label).toBe(true);
        }
      }
    }
  } finally {
    await api.patch('/preferences', { navStyle: 'icon-left', fullWidth: false });
  }
});

const SIDEBAR_WIDTH = 240;

test('in Full width the sidebar pushes the board and gives the space back', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Sidebar board', color: '#c9483b' });
  try {
    await api.seedStatuses(collection.id);
    await api.createTask({ title: 'Pin the plan', collectionId: collection.id });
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
    const sidebar = await openCollectionsSidebar(page);
    expect(await state()).toEqual({ ...before, left: before.left + SIDEBAR_WIDTH });
    await page.screenshot({ path: 'dist/screenshots/collections-sidebar-board-1000.png' });
    await page.mouse.click(700, 600);
    await expect(sidebar).toHaveCount(0);
    expect(await state()).toEqual(before);
  } finally {
    await api.patch('/preferences', { fullWidth: false });
    await api.deleteCollection(collection.id);
  }
});

test('a pinned sidebar stays on every screen after a reload and covers nothing', async ({ page, api }) => {
  test.setTimeout(240_000);
  const collection = await api.createCollection({ name: 'Sidebar pinned', color: '#c9483b' });
  const column = page.locator('.page-container');
  const bounds = () => column.evaluate((el) => {
    const { left, right } = el.getBoundingClientRect();
    const main = el.parentElement!;
    return { left, right, overflows: main.scrollWidth > main.clientWidth };
  });
  // One width with room to spare and one where the sidebar has to push the page.
  const widths = [1440, 800];
  const resize = async (width: number) => {
    await page.setViewportSize({ width, height: 900 });
    await expect(column.getByRole('heading').first()).toBeVisible();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  };
  const routes = ['/daily/list', '/daily/columns', '/inbox', '/habits', `/collection/${collection.id}`, '/collections', '/settings/general', '/help'];
  try {
    await page.goto('/inbox');
    for (const fullWidth of [false, true]) {
      await api.patch('/preferences', { fullWidth });
      for (const route of routes) {
        await page.evaluate(() => localStorage.removeItem('planner.collections.sidebarPinned.v1'));
        await page.goto(route);
        const unpinned = [];
        for (const width of widths) {
          await resize(width);
          unpinned.push(await bounds());
        }
        const sidebar = await openCollectionsSidebar(page);
        await sidebar.getByRole('button', { name: 'Always show collections' }).click();
        await page.reload();
        await expect(sidebar, route).toBeVisible();
        for (const [index, width] of widths.entries()) {
          const label = `${route} at ${width}px, full width ${fullWidth}`;
          const before = unpinned[index];
          await resize(width);
          await expect(async () => {
            const after = await bounds();
            expect(after.left, label).toBeGreaterThanOrEqual(SIDEBAR_WIDTH + 24);
            if (before.left >= SIDEBAR_WIDTH + 24) expect(after, label).toEqual(before);
            expect(after.overflows, label).toBe(before.overflows);
            expect(after.right, label).toBeLessThanOrEqual(width);
          }).toPass({ timeout: 5_000 });
          expect(await sidebar.evaluate((el) => el.contains(document.activeElement)), label).toBe(false);
        }
      }
    }
  } finally {
    await api.patch('/preferences', { fullWidth: false });
    await api.deleteCollection(collection.id);
  }
});

test('Esc peels one layer at a time and ends on the toggle', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Sidebar layers', color: '#c9483b' });
  const task = await api.createTask({ title: 'Keep these details open', collectionId: collection.id });
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/collection/${collection.id}?task=${task.id}`);
    const details = page.locator('.detail-panel');
    await expect(details).toBeVisible();
    await page.keyboard.press('g');
    await page.keyboard.press('c');
    const sidebar = collectionsSidebar(page);
    await expect(sidebar).toBeFocused();
    await expect(sidebar).toHaveCSS('outline-style', 'none');
    await page.keyboard.press('/');
    await expect(page.getByRole('dialog', { name: 'Search' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Search' })).toHaveCount(0);
    await expect(sidebar).toBeVisible();
    await sidebar.getByRole('link', { name: collection.name }).focus();
    await sidebar.getByRole('button', { name: `Actions for ${collection.name}` }).press('Enter');
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(sidebar).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sidebar).toHaveCount(0);
    await expect(details).toBeVisible();
    await expect(page.getByRole('button', { name: 'Collections sidebar' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(details).toHaveCount(0);
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('Back during a rename saves the name and closes the sidebar', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Sidebar draft', color: '#c9483b' });
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/daily/list');
    await page.getByRole('link', { name: 'Inbox', exact: true }).click();
    await expect(page).toHaveURL(/\/inbox$/);
    const sidebar = await openCollectionsSidebar(page);
    await sidebar.getByRole('link', { name: collection.name }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    await sidebar.getByRole('textbox', { name: 'Collection name…' }).fill('Sidebar draft kept');
    await page.goBack();
    await expect(page).toHaveURL(/\/daily\/list$/);
    await expect(sidebar).toHaveCount(0);
    await expect.poll(async () => (await api.fetchCollectionView(collection.id)).collection.name).toBe('Sidebar draft kept');
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('phone controls have 44px targets and the drawer covers the bottom bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/daily/list');
  const toggle = page.getByRole('button', { name: 'Collections sidebar' });
  await expect(toggle).toHaveCount(1);
  const box = (await toggle.boundingBox())!;
  const title = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
  expect(title.x % 24).toBeCloseTo(0, 0);
  const hits = (x: number, y: number) => toggle.evaluate((el, [px, py]) => el.contains(document.elementFromPoint(px, py)), [x, y]);
  const right = box.x + box.width;
  const middle = box.y + box.height / 2;
  for (const [x, y] of [[right - 43, middle], [right - 1, middle], [right - 22, middle - 21], [right - 22, middle + 21]]) {
    expect(await hits(x, y), `${x},${y}`).toBe(true);
  }

  const drawer = await openCollectionsSidebar(page);
  const close = drawer.getByRole('button', { name: 'Close' });
  const closeBox = (await close.boundingBox())!;
  expect([closeBox.width, closeBox.height]).toEqual([44, 44]);
  expect(await page.evaluate(() => document.elementFromPoint(100, 820)?.closest('#collections-sidebar') !== null)).toBe(true);
  expect(await page.evaluate(() => document.elementFromPoint(350, 820)?.className)).toBe('collections-sidebar-scrim');
  await close.click();
  await expect(drawer).toHaveCount(0);
  await expect(toggle).toBeFocused();
  await openCollectionsSidebar(page);
  await page.mouse.click(350, 400);
  await expect(drawer).toHaveCount(0);
});

test('a text selection that ends past the edge keeps the name field open', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Sidebar selection', color: '#c9483b' });
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/daily/list');
    const sidebar = await openCollectionsSidebar(page);
    await sidebar.getByRole('link', { name: collection.name }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    const field = sidebar.getByRole('textbox', { name: 'Collection name…' });
    const box = (await field.boundingBox())!;
    await page.mouse.move(box.x + 4, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(400, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect(field).toBeFocused();
    await page.mouse.click(700, 700);
    await expect(sidebar).toHaveCount(0);
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('Tab never reaches the page behind the phone drawer', async ({ page, api }) => {
  const collection = await api.createCollection({ name: 'Sidebar focus', color: '#c9483b' });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/daily/list');
    const drawer = await openCollectionsSidebar(page);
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
    await expect(page.getByRole('button', { name: 'Collections sidebar' })).toBeFocused();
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
    await page.route('**/pages/CollectionsLayout.tsx*', async (route) => {
      await pageHeld;
      await route.continue();
    });
    await page.goto('/inbox');
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Collections' }).click();
    await expect(page).toHaveURL(/\/collections$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Inbox' })).toBeVisible();
    const sidebar = await openCollectionsSidebar(page);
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
