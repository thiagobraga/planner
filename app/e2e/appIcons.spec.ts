import { expect } from '@playwright/test';
import { test } from './coverage-fixture';

test.describe('App icons and launch images', () => {
  test.describe('on a retina screen', () => {
    test.use({ deviceScaleFactor: 2 });

    test('the login logo loads its 2x source', async ({ page }) => {
      await page.goto('/login');
      const logo = page.locator('img[src="/images/logo/logo-64x64.png"]');
      await expect(logo).toBeVisible();
      await expect
        .poll(() => logo.evaluate((img: HTMLImageElement) => (img.complete && img.naturalWidth > 0 ? img.currentSrc : '')))
        .toMatch(/\/images\/logo\/logo-128x128\.png$/);
    });
  });
});
