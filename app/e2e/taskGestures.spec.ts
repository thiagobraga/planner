import { mkdir } from 'node:fs/promises';
import type { BrowserContext, Locator, Page } from '@playwright/test';
import { expect, STORAGE_STATE_PATH, test, type AuthedApi } from './fixtures/api';

type TouchType = 'touchStart' | 'touchMove' | 'touchEnd';

test.use({ storageState: STORAGE_STATE_PATH });

const SHOTS = 'dist/screenshots';
const row = (page: Page, id: string) => page.locator(`[data-task-id="${id}"]`);

async function seed(api: AuthedApi) {
  const collection = await api.createCollection({ name: 'Gestures', color: '#c9483b' });
  const a = await api.createTask({ collectionId: collection.id, title: 'Alpha' });
  const b = await api.createTask({ collectionId: collection.id, title: 'Bravo' });
  const c = await api.createTask({ collectionId: collection.id, title: 'Charlie' });
  return { collection, a, b, c };
}

async function layout(api: AuthedApi, collectionId: string) {
  const view = await api.fetchCollectionView(collectionId);
  return view.tasks
    .map((t) => ({ title: t.title, parent: t.parentTaskId ?? null, order: t.orderValue }))
    .sort((x, y) => x.order - y.order);
}

async function center(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('no box');
  return { x: box.x + 60, y: box.y + box.height / 2 };
}

/** Press, travel in steps, release with a mouse. */
async function mouseDrag(page: Page, from: Locator, dx: number, dy: number) {
  const start = await center(from);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i += 1) await page.mouse.move(start.x + (dx * i) / 10, start.y + (dy * i) / 10);
  await page.waitForTimeout(150);
  await page.mouse.up();
}

/** Touch hold then move, through CDP because Playwright has no touch drag. */
async function touchHoldDrag(context: BrowserContext, page: Page, from: Locator, dx: number, dy: number, holdMs = 450) {
  const cdp = await context.newCDPSession(page);
  const start = await center(from);
  const send = (type: TouchType, x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await send('touchStart', start.x, start.y);
  await page.waitForTimeout(holdMs);
  for (let i = 1; i <= 10; i += 1) {
    await send('touchMove', start.x + (dx * i) / 10, start.y + (dy * i) / 10);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(150);
  await send('touchEnd', 0, 0);
  await cdp.detach();
}

test.describe('desktop', () => {
  test('click selects and opens the menu, double click opens details', async ({ page, api }) => {
    const { collection, a } = await seed(api);
    try {
      await page.goto(`/collection/${collection.id}`);
      await row(page, a.id).getByText('Alpha').click();
      await expect(row(page, a.id)).toHaveClass(/task-item--selected/);
      await expect(page.getByRole('menu')).toBeVisible();
      await expect(page).not.toHaveURL(/task=/);
      await mkdir(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/gesture-desktop-click-menu.png` });

      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toHaveCount(0);

      await row(page, a.id).getByText('Alpha').dblclick();
      await expect(page).toHaveURL(new RegExp(`task=${a.id}`));
      await expect(page.getByRole('menu')).toHaveCount(0);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${SHOTS}/gesture-desktop-double-click-details.png` });
    } finally {
      await api.deleteCollection(collection.id);
    }
  });

  test('press and move reorders, nests under a task and promotes a child', async ({ page, api }) => {
    const { collection, c } = await seed(api);
    try {
      await page.goto(`/collection/${collection.id}`);
      const rowHeight = (await row(page, c.id).boundingBox())!.height;

      // Reorder: Charlie above Alpha.
      await mouseDrag(page, row(page, c.id), 0, -rowHeight * 2);
      await expect.poll(async () => (await layout(api, collection.id)).map((t) => t.title)).toEqual(['Charlie', 'Alpha', 'Bravo']);

      // Nest: Bravo one step right becomes a child of the row above it.
      await mouseDrag(page, row(page, (await api.fetchCollectionView(collection.id)).tasks.find((t) => t.title === 'Bravo')!.id), 30, 2);
      await expect.poll(async () => (await layout(api, collection.id)).find((t) => t.title === 'Bravo')?.parent).toBe(
        (await api.fetchCollectionView(collection.id)).tasks.find((t) => t.title === 'Alpha')!.id,
      );
      await page.screenshot({ path: `${SHOTS}/gesture-desktop-nested.png` });

      // Promote: one step left makes it a top level task again.
      const bravo = (await api.fetchCollectionView(collection.id)).tasks.find((t) => t.title === 'Bravo')!;
      await mouseDrag(page, row(page, bravo.id), -30, 2);
      await expect.poll(async () => (await layout(api, collection.id)).find((t) => t.title === 'Bravo')?.parent).toBeNull();
    } finally {
      await api.deleteCollection(collection.id);
    }
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('tap selects and opens the menu, double tap opens details', async ({ page, api }) => {
    const { collection, a } = await seed(api);
    try {
      await page.goto(`/collection/${collection.id}`);
      await row(page, a.id).getByText('Alpha').tap();
      await expect(row(page, a.id)).toHaveClass(/task-item--selected/);
      await expect(page.getByRole('menu')).toBeVisible();
      await expect(page).not.toHaveURL(/task=/);
      await mkdir(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/gesture-phone-tap-menu.png` });

      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toHaveCount(0);

      const target = row(page, a.id).getByText('Alpha');
      await target.tap();
      await target.tap();
      await expect(page).toHaveURL(new RegExp(`task=${a.id}`));
      await expect(page.getByRole('menu')).toHaveCount(0);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${SHOTS}/gesture-phone-double-tap-details.png` });
    } finally {
      await api.deleteCollection(collection.id);
    }
  });

  test('hold then move reorders, nests and promotes; a quick swipe does not', async ({ page, api, context }) => {
    const { collection, b, c } = await seed(api);
    try {
      await page.goto(`/collection/${collection.id}`);
      const rowHeight = (await row(page, c.id).boundingBox())!.height;

      // No hold: moving straight away must leave the order alone (it scrolls instead).
      await touchHoldDrag(context, page, row(page, c.id), 0, -rowHeight * 2, 0);
      await page.waitForTimeout(400);
      expect((await layout(api, collection.id)).map((t) => t.title)).toEqual(['Alpha', 'Bravo', 'Charlie']);

      // Hold, then reorder.
      await touchHoldDrag(context, page, row(page, c.id), 0, -rowHeight * 2);
      await expect.poll(async () => (await layout(api, collection.id)).map((t) => t.title)).toEqual(['Charlie', 'Alpha', 'Bravo']);

      // Hold, then nest.
      await touchHoldDrag(context, page, row(page, b.id), 30, 2);
      await expect.poll(async () => (await layout(api, collection.id)).find((t) => t.title === 'Bravo')?.parent).not.toBeNull();
      await page.screenshot({ path: `${SHOTS}/gesture-phone-nested.png` });

      // Hold, then promote.
      await touchHoldDrag(context, page, row(page, b.id), -30, 2);
      await expect.poll(async () => (await layout(api, collection.id)).find((t) => t.title === 'Bravo')?.parent).toBeNull();
    } finally {
      await api.deleteCollection(collection.id);
    }
  });

  test('hold then move onto the Inbox tab files the task into Inbox', async ({ page, api, context }) => {
    const { collection, b } = await seed(api);
    try {
      await page.goto(`/collection/${collection.id}`);
      const start = await center(row(page, b.id));
      const target = (await page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('link', { name: 'Inbox', exact: true })
        .boundingBox())!;
      await touchHoldDrag(
        context, page, row(page, b.id),
        target.x + target.width / 2 - start.x,
        target.y + target.height / 2 - start.y,
      );
      await expect.poll(async () => (await api.get<{ tasks: { id: string }[] }>('/views/inbox')).tasks.some((t) => t.id === b.id)).toBe(true);
      expect((await layout(api, collection.id)).map((t) => t.title)).toEqual(['Alpha', 'Charlie']);
    } finally {
      await api.delete(`/tasks/${b.id}`).catch(() => {});
      await api.deleteCollection(collection.id);
    }
  });

  test('a hold released in place changes nothing and opens no menu', async ({ page, api, context }) => {
    const { collection, b } = await seed(api);
    try {
      await page.goto(`/collection/${collection.id}`);
      await touchHoldDrag(context, page, row(page, b.id), 0, 0, 600);
      await page.waitForTimeout(500);
      expect((await layout(api, collection.id)).map((t) => t.title)).toEqual(['Alpha', 'Bravo', 'Charlie']);
      await expect(page.getByRole('menu')).toHaveCount(0);
    } finally {
      await api.deleteCollection(collection.id);
    }
  });
});
