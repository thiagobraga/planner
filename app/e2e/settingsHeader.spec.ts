import { mkdir } from 'node:fs/promises';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';

test.use({ storageState: STORAGE_STATE_PATH });

test('Settings header contains its wrapped subtitle at phone, tablet and desktop widths', async ({ page }) => {
  await page.goto('/settings/appearance');
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  const subtitle = page.locator('.page-header-subtitle');
  await mkdir('dist/screenshots', { recursive: true });
  for (const width of [390, 660, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(subtitle).toBeVisible();
    await expect.poll(() => subtitle.evaluate((element) => {
      const header = element.closest('header')!.getBoundingClientRect();
      const text = element.getBoundingClientRect();
      return { fits: element.scrollHeight <= element.clientHeight && element.scrollWidth <= element.clientWidth, contained: text.bottom <= header.bottom };
    }), `${width}px`).toEqual({ fits: true, contained: true });
    await page.screenshot({ path: `dist/screenshots/settings-header-${width}.png` });
  }
});
