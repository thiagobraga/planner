import { expect, request, type APIRequestContext, type Page } from '@playwright/test';
import { test } from './coverage-fixture';
import { API_URL } from './fixtures/api';
import { openCollectionsSidebar } from './fixtures/collectionsSidebar';

/** An agent manages habits and collections over MCP; the open tab follows without a reload. */

test.use({ trace: 'off', video: 'off' });

async function registerAndMintToken(page: Page): Promise<APIRequestContext> {
  await page.goto('/register');
  await page.locator('input[type="email"]').fill(`e2e-mcp-manage-${Date.now()}@example.com`);
  await page.locator('input[type="password"]').fill('Correct-Horse-Battery-Staple-99!');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/(daily|today|inbox)/, { timeout: 15000 });

  await page.goto('/settings/integrations');
  await page.getByRole('button', { name: 'New token' }).click();
  await page.getByPlaceholder('e.g. Claude Desktop on laptop').fill('Manager agent');
  await page.getByText('Read & write').click();
  await page.getByRole('button', { name: 'Create token' }).click();
  const secret = page.getByRole('textbox', { name: 'API tokens' });
  await expect(secret).toHaveValue(/^plnr_/);
  const token = await secret.inputValue();
  await page.getByRole('button', { name: 'Done' }).click();

  return request.newContext({
    ignoreHTTPSErrors: true,
    extraHTTPHeaders: { Authorization: `Bearer ${token}`, Accept: 'application/json, text/event-stream' },
  });
}

async function callMcp(agent: APIRequestContext, name: string, args: object): Promise<string> {
  const response = await agent.post(`${API_URL}/mcp`, {
    data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
  });
  expect(response.status()).toBe(200);
  const { result } = await response.json();
  expect(result.isError, result.content[0].text).not.toBe(true);
  return result.content[0].text;
}

test('habits and collections changed through MCP show up live and in the activity list', async ({ page }) => {
  const agent = await registerAndMintToken(page);
  try {
    await page.getByRole('link', { name: 'Habits', exact: true }).first().click();
    await expect(page).toHaveURL(/\/habits/);
    await expect(page.getByText('Stretch daily')).toHaveCount(0);

    await callMcp(agent, 'create_habit', { name: 'Stretch daily' });
    await expect(page.getByText('Stretch daily').first()).toBeVisible();

    await page.getByRole('link', { name: 'Collections', exact: true }).first().click();
    await expect(page).toHaveURL(/\/collections/);
    await expect(page.getByRole('heading', { level: 1, name: 'Collections' })).toBeVisible();
    await openCollectionsSidebar(page);
    await callMcp(agent, 'create_collection', { name: 'Agent garden' });
    await expect(page.getByRole('link', { name: /Agent garden/ }).first()).toBeVisible();
    await callMcp(agent, 'update_collection', { collection: 'Agent garden', name: 'Agent orchard' });
    await expect(page.getByRole('link', { name: /Agent orchard/ }).first()).toBeVisible();

    await callMcp(agent, 'import_markdown', {
      source_path: 'e2e/spec', title: 'Imported spec', plan: '- [ ] first step', collection: 'Agent orchard', due: 'today',
    });
    await page.getByRole('link', { name: /Agent orchard/ }).first().click();
    await expect(page.getByText('Imported spec').first()).toBeVisible();

    await callMcp(agent, 'archive_collection', { collection: 'Agent orchard' });

    await page.goto('/settings/integrations');
    const recent = page.getByRole('list', { name: 'Recent agent activity' });
    await expect(recent).toContainText('Archived "Agent orchard"');
    await expect(recent).toContainText('Created "Stretch daily"');
    await expect(recent).toContainText('via Manager agent');

    await recent.screenshot({ path: 'dist/screenshots/mcp-activity-desktop.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(recent).toBeVisible();
    await page.screenshot({ path: 'dist/screenshots/mcp-activity-390.png', fullPage: true });
  } finally {
    await agent.dispose();
  }
});
