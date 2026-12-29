import { mkdir } from 'node:fs/promises';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';

test.use({ storageState: STORAGE_STATE_PATH });

const ROUTES = [
  { name: 'daily', path: '/daily/list' },
  { name: 'inbox', path: '/inbox' },
  { name: 'habits', path: '/habits' },
  { name: 'collections', path: '/collections' },
  { name: 'settings', path: '/settings/general' },
];

/**
 * Reads the rendered dot-grid X offset directly from the screenshot PNG (via browser canvas)
 * so we verify actual painted dot positions, not just CSS property strings.
 */
async function measureDotGridMod24(
  page: import('@playwright/test').Page,
  pngBuffer: Buffer,
  colX: number,
  scanYStart: number,
  scanYEnd: number,
): Promise<number | null> {
  const b64 = pngBuffer.toString('base64');
  return page.evaluate(
    async ({ b64, colX, scanYStart, scanYEnd }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = rej;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const { data, width } = ctx.getImageData(0, 0, img.width, img.height);
      const idx = (x: number, y: number) => (y * width + x) * 4;
      const bgI = idx(width - 60, img.height - 60);
      const bgR = data[bgI];
      const bgG = data[bgI + 1];
      const bgB = data[bgI + 2];

      const xs: number[] = [];
      for (let x = 0; x < Math.min(width, Math.ceil(colX) + 96); x++) {
        for (let y = scanYStart; y < scanYEnd; y++) {
          const i = idx(x, y);
          const diff = Math.abs(data[i] - bgR) + Math.abs(data[i + 1] - bgG) + Math.abs(data[i + 2] - bgB);
          if (diff >= 5 && diff <= 90) {
            xs.push(x);
            break;
          }
        }
      }
      if (!xs.length) return null;
      const groups: number[][] = [];
      for (const x of xs) {
        if (!groups.length || x > groups[groups.length - 1][groups[groups.length - 1].length - 1] + 2) {
          groups.push([x]);
        } else {
          groups[groups.length - 1].push(x);
        }
      }
      // Pick the dot center closest to colX
      const centers = groups.map((g) => g.reduce((a, b) => a + b, 0) / g.length);
      let best = Infinity;
      for (const c of centers) {
        const dist = Math.abs(c - colX);
        if (dist < best) best = dist;
      }
      return Math.round(best * 10) / 10;
    },
    { b64, colX, scanYStart, scanYEnd },
  );
}

test('tabs, page heading, content column, and dot grid align across all views in normal and full width', async ({ page, api }) => {
  const collection = await api.createCollection({ name: `Align ${Date.now()}`, color: '#c9483b' });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await api.patch('/preferences', { locale: 'pt-BR', navStyle: 'icon-left', background: 'beige' });
    await mkdir('dist/screenshots/alignment', { recursive: true });

    for (const fullWidth of [false, true]) {
      const mode = fullWidth ? 'full' : 'normal';
      await api.patch('/preferences', { fullWidth });

      for (const route of ROUTES) {
        await page.goto(route.path);
        await page.locator('.main-content h1').first().waitFor({ state: 'visible' });

        const metrics = await page.evaluate(() => {
          const nav = document.querySelector('.topbar-nav') as HTMLElement;
          const actions = document.querySelector('.topbar-actions') as HTMLElement;
          const brand = document.querySelector('.topbar-brand-name') as HTMLElement;
          const col = document.querySelector('.page-container') as HTMLElement;
          const h1 = document.querySelector('.main-content h1') as HTMLElement;
          const navRect = nav.getBoundingClientRect();
          const actionsRect = actions.getBoundingClientRect();
          const brandRect = brand.getBoundingClientRect();
          const colRect = col.getBoundingClientRect();
          const h1Rect = h1.getBoundingClientRect();
          return {
            brandX: Math.round(brandRect.x * 10) / 10,
            navX: Math.round(navRect.x * 10) / 10,
            actionsRight: Math.round(actionsRect.right * 10) / 10,
            colX: Math.round(colRect.x * 10) / 10,
            colRight: Math.round(colRect.right * 10) / 10,
            h1X: Math.round(h1Rect.x * 10) / 10,
          };
        });

        const shotPath = `dist/screenshots/alignment/${route.name}-${mode}.png`;
        const png = await page.screenshot({ path: shotPath });

        expect(metrics.brandX, `${route.name} (${mode}): BulletPlanner`).toBe(24);
        expect(
          Math.abs(metrics.navX - metrics.colX),
          `${route.name} (${mode}): tabs(${metrics.navX}) vs column(${metrics.colX})`,
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(metrics.h1X - metrics.colX),
          `${route.name} (${mode}): h1(${metrics.h1X}) vs column(${metrics.colX})`,
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(metrics.actionsRight - metrics.colRight),
          `${route.name} (${mode}): actionsRight(${metrics.actionsRight}) vs colRight(${metrics.colRight})`,
        ).toBeLessThanOrEqual(1);

        // Settings fills the viewport height with form controls; check dot grid on the four main journal views
        if (route.name !== 'settings') {
          const dotDist = await measureDotGridMod24(page, png, metrics.colX, 650, 740);
          expect(
            dotDist,
            `${route.name} (${mode}): dot grid distance from colX(${metrics.colX})`,
          ).not.toBeNull();
          expect(
            dotDist!,
            `${route.name} (${mode}): dot grid should land on colX(${metrics.colX}), got ${dotDist}px off`,
          ).toBeLessThanOrEqual(1);
        }
      }
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await api.patch('/preferences', { fullWidth: false });
    await page.goto('/daily/list');
    await page.locator('.main-content h1').first().waitFor({ state: 'visible' });
    await page.screenshot({ path: 'dist/screenshots/alignment/daily-390.png' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  } finally {
    await api.patch('/preferences', { fullWidth: false }).catch(() => {});
    await api.deleteCollection(collection.id).catch(() => {});
  }
});
