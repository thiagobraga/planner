import { mkdir } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, STORAGE_STATE_PATH, test, type AuthedApi } from './fixtures/api';

type TouchType = 'touchStart' | 'touchMove' | 'touchEnd';

const SHOTS = 'dist/screenshots';
const PAGE_DATA = /\/api\/v1\/(views|daily|habits)\b/;

const SIZES = {
  phone: { width: 390, height: 844 },
  tablet: { width: 820, height: 1180 },
} as const;

interface Point { x: number; y: number }

/** Opens a page once the sync socket is up, since offline pages do not refresh. */
async function open(page: Page, path: string) {
  const socket = page.waitForEvent('websocket', (ws) => ws.url().includes('/socket.io/'));
  await page.goto(path);
  await (await socket).waitForEvent('framereceived');
}

/** One finger, through CDP because Playwright has no touch drag. */
async function touch(page: Page, from: Point, to: Point, options: { holdMs?: number; beforeRelease?: () => Promise<void> } = {}) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: TouchType, point?: Point) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
  await send('touchStart', from);
  if (options.holdMs) await page.waitForTimeout(options.holdMs);
  for (let i = 1; i <= 12; i += 1) {
    await send('touchMove', { x: from.x + ((to.x - from.x) * i) / 12, y: from.y + ((to.y - from.y) * i) / 12 });
    await page.waitForTimeout(12);
  }
  await options.beforeRelease?.();
  await send('touchEnd');
  await cdp.detach();
}

/** Counts page data requests from now on. */
function countLoads(page: Page) {
  const loads: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'GET' && PAGE_DATA.test(request.url())) loads.push(request.url());
  });
  return loads;
}

/** From now on the server answers with `after` wherever it said `before`. */
async function changeOnServer(page: Page, before: string, after: string) {
  await page.route(PAGE_DATA, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replaceAll(before, after) });
  });
}

const main = (page: Page) => page.locator('main.app-shell-main-content');
const row = (page: Page, id: string) => page.locator(`[data-task-id="${id}"]`);

async function pointIn(page: Page, id: string): Promise<Point> {
  const box = await row(page, id).boundingBox();
  if (!box) throw new Error('row has no box');
  return { x: box.x + 60, y: box.y + box.height / 2 };
}

async function seedCollection(api: AuthedApi, count = 3) {
  const collection = await api.createCollection({ name: `Pull ${Date.now()}`, color: '#c9483b' });
  const tasks = [];
  for (let i = 0; i < count; i += 1) {
    tasks.push(await api.createTask({ collectionId: collection.id, title: `Pull task ${i + 1}` }));
  }
  return { collection, tasks };
}

test.describe('desktop', () => {
  test.use({ storageState: STORAGE_STATE_PATH, viewport: { width: 1440, height: 900 } });

  test('the indicator stays out of sight without a pull', async ({ page, api }) => {
    const { collection } = await seedCollection(api);
    try {
      for (const path of ['/daily', `/collection/${collection.id}`]) {
        await page.goto(path);
        await expect(page.locator('.pull-to-refresh-disc')).toHaveCSS('opacity', '0');
      }
    } finally {
      await api.deleteCollection(collection.id);
    }
  });
});

for (const [device, viewport] of Object.entries(SIZES)) {
  test.describe(device, () => {
    test.use({ storageState: STORAGE_STATE_PATH, viewport, hasTouch: true, isMobile: true });

    test('a pull shows what changed on Daily, Inbox, a collection and Habits', async ({ page, api }) => {
      test.setTimeout(90_000);
      const stamp = Date.now();
      const { collection } = await seedCollection(api);
      const today = new Date().toLocaleDateString('en-CA');
      const daily = await api.createTask({ title: `Old daily ${stamp}`, dueDate: today });
      const inbox = await api.createTask({ title: `Old inbox ${stamp}` });
      const habit = await api.post<{ id: string }>('/habits', { name: `Old habit ${stamp}` });
      await mkdir(SHOTS, { recursive: true });

      const pages = [
        { path: '/daily', before: `Old daily ${stamp}`, after: `New daily ${stamp}` },
        { path: '/inbox', before: `Old inbox ${stamp}`, after: `New inbox ${stamp}` },
        { path: `/collection/${collection.id}`, before: 'Pull task 2', after: 'Fresh task 2' },
        { path: '/habits', before: `Old habit ${stamp}`, after: `New habit ${stamp}` },
      ];
      try {
        for (const { path, before, after } of pages) {
          await test.step(path, async () => {
            await open(page, path);
            await expect(main(page).getByText(before).first()).toBeVisible();
            await page.evaluate(() => { (window as unknown as { sameDocument: boolean }).sameDocument = true; });
            await changeOnServer(page, before, after);

            const x = viewport.width / 2;
            await touch(page, { x, y: 180 }, { x, y: 480 }, {
              beforeRelease: async () => {
                await expect(main(page).getByText(before).first()).toBeVisible();
                await page.screenshot({ path: `${SHOTS}/pull-${device}-${path.split('/')[1]}.png` });
              },
            });

            await expect(main(page).getByText(after).first()).toBeVisible();
            await expect(main(page).getByText(before)).toHaveCount(0);
            expect(await page.evaluate(() => (window as unknown as { sameDocument?: boolean }).sameDocument)).toBe(true);
            await page.unroute(PAGE_DATA);
          });
        }
      } finally {
        await api.deleteCollection(collection.id);
        await api.delete(`/tasks/${daily.id}`);
        await api.delete(`/tasks/${inbox.id}`);
        await api.delete(`/habits/${habit.id}`);
      }
    });

    // Gesture rules depend on touch, not on size, so the tablet only checks its own layout above.
    if (device !== 'phone') return;

    test('a pull that starts on a task neither selects nor moves it', async ({ page, api }) => {
      const { collection, tasks } = await seedCollection(api);
      try {
        await open(page, `/collection/${collection.id}`);
        const from = await pointIn(page, tasks[0].id);
        const loads = countLoads(page);
        await touch(page, from, { x: from.x, y: from.y + 300 });

        await expect.poll(() => loads.length).toBeGreaterThan(0);
        await page.waitForTimeout(700);
        await expect(page.getByRole('menu')).toHaveCount(0);
        await expect(row(page, tasks[0].id)).not.toHaveClass(/task-item--selected/);
        const view = await api.fetchCollectionView(collection.id);
        const order = [...view.tasks].sort((a, b) => a.orderValue - b.orderValue).map((task) => task.title);
        expect(order).toEqual(['Pull task 1', 'Pull task 2', 'Pull task 3']);
      } finally {
        await api.deleteCollection(collection.id);
      }
    });

    test('a short pull, a pull pushed back, a sideways swipe and a scrolled page load nothing', async ({ page, api }) => {
      const { collection, tasks } = await seedCollection(api, 60);
      try {
        await open(page, `/collection/${collection.id}`);
        await expect(row(page, tasks[0].id)).toBeVisible();
        const start = await pointIn(page, tasks[2].id);
        const loads = countLoads(page);

        await touch(page, start, { x: start.x, y: start.y + 30 });
        await touch(page, start, { x: start.x + 200, y: start.y + 20 });

        const cdp = await page.context().newCDPSession(page);
        const send = (type: TouchType, y?: number) =>
          cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: start.x, y }] });
        await send('touchStart', start.y);
        for (const y of [40, 120, 240, 300, 200, 80, 10]) await send('touchMove', start.y + y);
        await send('touchEnd');

        await touch(page, { x: start.x, y: 700 }, { x: start.x, y: 300 });
        await page.waitForTimeout(500);
        const top = () => row(page, tasks[0].id).evaluate((el) => el.getBoundingClientRect().top);
        const scrolledTop = await top();
        expect(scrolledTop).toBeLessThan(start.y - 100);
        await touch(page, { x: start.x, y: 400 }, { x: start.x, y: 450 });
        await page.waitForTimeout(800);
        expect(loads).toEqual([]);
      } finally {
        await api.deleteCollection(collection.id);
      }
    });

    test('holding a task and moving down drags it and never pulls', async ({ page, api }) => {
      const { collection, tasks } = await seedCollection(api);
      try {
        await open(page, `/collection/${collection.id}`);
        const from = await pointIn(page, tasks[0].id);
        const last = await pointIn(page, tasks[2].id);
        await touch(page, from, { x: from.x, y: last.y + 6 }, {
          holdMs: 450,
          beforeRelease: async () => {
            await page.waitForTimeout(150);
            await expect(page.locator('.pull-to-refresh')).toHaveAttribute('data-phase', 'idle');
          },
        });
        await expect.poll(async () => {
          const view = await api.fetchCollectionView(collection.id);
          return [...view.tasks].sort((a, b) => a.orderValue - b.orderValue)[0].title;
        }).toBe('Pull task 2');
      } finally {
        await api.deleteCollection(collection.id);
      }
    });
  });
}
