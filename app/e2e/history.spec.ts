import { expect, request, type Page } from '@playwright/test';
import { test } from './coverage-fixture';
import { API_URL } from './fixtures/api';

async function registerAndLogin(page: Page) {
  await page.goto('/register');
  await page.locator('input[type="email"]').fill(`e2e-history-${Date.now()}@example.com`);
  await page.locator('input[type="password"]').fill('Correct-Horse-Battery-Staple-99!');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/(daily|today|inbox)/, { timeout: 15000 });
}

test('History separates my changes from my agents\' and updates while open', async ({ page }) => {
  await registerAndLogin(page);
  await page.goto('/settings/integrations');
  await page.getByRole('button', { name: 'New token' }).click();
  await page.getByPlaceholder('e.g. Claude Desktop on laptop').fill('Nightly agent');
  await page.getByText('Read & write').click();
  await page.getByRole('button', { name: 'Create token' }).click();
  const rawToken = await page.getByRole('textbox', { name: 'API tokens' }).inputValue();
  await page.getByRole('button', { name: 'Done' }).click();

  await page.goto('/inbox');
  await expect(page.getByRole('heading', { name: 'Inbox' })).toBeVisible();
  await page.locator('main').click({ position: { x: 260, y: 4 } });
  await page.keyboard.press('q');
  const quickAdd = page.getByRole('dialog', { name: 'Quick add task' });
  await quickAdd.getByRole('textbox', { name: 'Task title' }).fill('Written by me');
  await quickAdd.getByRole('button', { name: 'Add Task' }).click();
  await expect(page.getByText('Written by me')).toBeVisible();

  await page.getByRole('button', { name: 'Planner menu' }).click();
  await page.getByRole('menuitem', { name: 'History' }).click();
  await expect(page).toHaveURL(/\/history$/);
  const main = page.getByRole('main');
  await expect(main).toContainText('Created "Written by me"');

  await page.getByRole('button', { name: 'Agents' }).click();
  await expect(main).toContainText('No agent activity yet.');

  const agent = await request.newContext({ ignoreHTTPSErrors: true, extraHTTPHeaders: { Authorization: `Bearer ${rawToken}` } });
  expect((await agent.post(`${API_URL}/tasks`, { data: { title: 'Written by the agent' } })).status()).toBe(201);
  await agent.dispose();
  await expect(main).toContainText('Created "Written by the agent" · Inbox · via Nightly agent');
  await expect(main).not.toContainText('Written by me');

  await page.getByRole('button', { name: 'Mine' }).click();
  await expect(main).toContainText('Written by me');
  await expect(main).not.toContainText('Written by the agent');

  await page.getByRole('button', { name: 'All', exact: true }).click();
  await main.getByRole('link', { name: '"Written by the agent"' }).click();
  await expect(page).toHaveURL(/show=all.*task=/);
});
