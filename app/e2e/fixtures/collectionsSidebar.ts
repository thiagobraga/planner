import type { Locator, Page } from '@playwright/test';
import { expect } from './api';

export function collectionsSidebar(page: Page): Locator {
  return page.getByLabel('Collection tree');
}

export function collectionsToggle(page: Page): Locator {
  return page.getByRole('button', { name: 'Collections sidebar' });
}

export function collectionsTab(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Collections' });
}

export async function openCollectionsDrawer(page: Page): Promise<Locator> {
  await collectionsTab(page).click();
  const drawer = collectionsSidebar(page);
  await expect(drawer).toBeVisible();
  await drawer.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
  return drawer;
}
