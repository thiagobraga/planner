import type { Locator, Page } from '@playwright/test';
import { expect } from './api';

/** Opens the collections sidebar (a drawer on phones) and waits for it to stop moving. */
export async function openCollectionsSidebar(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Collections sidebar' }).click();
  const sidebar = collectionsSidebar(page);
  await expect(sidebar).toBeVisible();
  await sidebar.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
  return sidebar;
}

export function collectionsSidebar(page: Page): Locator {
  return page.getByLabel('Collection tree');
}
