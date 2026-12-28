import { mkdir } from 'node:fs/promises';
import type { Locator } from '@playwright/test';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';
import { collectionsSidebar, openCollectionsDrawer } from './fixtures/collectionsSidebar';

test.use({ storageState: STORAGE_STATE_PATH, hasTouch: true, isMobile: true, viewport: { width: 390, height: 780 } });

async function expectHeaderOnGrid(tree: Locator, firstRow: Locator) {
  const [panel, heading, addButton, row] = (await Promise.all([
    tree, tree.getByRole('heading', { name: 'Collections' }), tree.getByRole('button', { name: 'Add collection' }), firstRow,
  ].map((locator) => locator.boundingBox()))).map((box) => box!);
  const middle = (box: typeof panel) => box.y - panel.y + box.height / 2;
  expect(middle(heading)).toBeCloseTo(36, 0);
  expect(middle(addButton)).toBeCloseTo(36, 0);
  expect((middle(row) - 12) % 24).toBeCloseTo(0, 0);
}

test('collections tree heading and rows start on the dot grid at 390px', async ({ page, api }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  const suffix = Date.now().toString(36).slice(-4);
  const parentName = `Grid parent ${suffix}`;
  const createdIds: string[] = [];
  try {
    const parent = await api.createCollection({ name: parentName, color: '#c9483b' });
    createdIds.push(parent.id);
    await api.createCollection({ name: `Grid child ${suffix}`, color: '#65788a', parentId: parent.id });

    await page.setViewportSize({ width: 390, height: 780 });
    await page.goto('/collections');
    const title = page.getByRole('heading', { level: 1, name: 'Collections' });
    await expect(title).toBeVisible();
    expect((await title.boundingBox())!.x % 24).toBeCloseTo(0, 0);
    const tree = await openCollectionsDrawer(page);
    const heading = tree.getByRole('heading', { name: 'Collections' });
    const parentLink = tree.getByRole('link', { name: parentName });
    const childLink = tree.getByRole('link', { name: `Grid child ${suffix}` });
    await expect(childLink).toBeVisible();

    const onGrid = async (locator: typeof heading) => {
      const box = await locator.boundingBox();
      return box!.x % 24;
    };
    expect((await heading.boundingBox())!.x).toBeCloseTo(24, 0);
    expect(await onGrid(parentLink)).toBeCloseTo(0, 0);
    const toggle = tree.getByRole('button', { name: `Collapse ${parentName}` });
    await expect(toggle).toBeVisible();
    expect((await toggle.boundingBox())!.x).toBeCloseTo(0, 0);
    const parentDot = tree.getByRole('button', { name: `Change color for ${parentName}` }).locator('span');
    const dot = (await parentDot.boundingBox())!;
    expect(dot.x + dot.width / 2).toBeCloseTo((await heading.boundingBox())!.x + 8, 0);
    expect(await onGrid(childLink)).toBeCloseTo(0, 0);
    await expectHeaderOnGrid(tree, parentLink);

    await mkdir('dist/screenshots', { recursive: true });
    await page.screenshot({ path: 'dist/screenshots/collections-mobile-grid.png' });
  } finally {
    for (const id of createdIds) await api.deleteCollection(id).catch(() => {});
  }
  expect(errors).toEqual([]);
});

test('collections tree desktop view', async ({ browser, api }) => {
  const suffix = Date.now().toString(36).slice(-4);
  const parentName = `Grid parent ${suffix}`;
  const createdIds: string[] = [];
  const context = await browser.newContext({
    storageState: STORAGE_STATE_PATH,
    viewport: { width: 1280, height: 700 },
  });
  try {
    const parent = await api.createCollection({ name: parentName, color: '#c9483b' });
    createdIds.push(parent.id);
    await api.createCollection({ name: `Grid child ${suffix}`, color: '#65788a', parentId: parent.id });
    const page = await context.newPage();
    await page.goto('/collections');
    const tree = collectionsSidebar(page);
    await expect(tree.getByRole('link', { name: `Grid child ${suffix}` })).toBeVisible();
    await expectHeaderOnGrid(tree, tree.getByRole('link', { name: parentName }));
    await mkdir('dist/screenshots', { recursive: true });
    await page.screenshot({ path: 'dist/screenshots/collections-desktop-grid.png' });
  } finally {
    await context.close();
    for (const id of createdIds) await api.deleteCollection(id).catch(() => {});
  }
});
