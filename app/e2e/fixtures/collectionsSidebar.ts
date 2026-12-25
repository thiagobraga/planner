import type { Locator, Page } from '@playwright/test';
import { expect } from './api';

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
