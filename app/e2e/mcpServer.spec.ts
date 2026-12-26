import { expect, request, type APIRequestContext, type Page } from '@playwright/test';
import { test } from './coverage-fixture';
import { API_URL } from './fixtures/api';
import { openBoard, statusColumn } from './specs/board/helpers';

/** Covers the MCP endpoint end to end: token from Settings, tools/call over HTTP, live update in an open tab. */

const ACCEPT = 'application/json, text/event-stream';

test.use({ trace: 'off', video: 'off' });

async function registerAndLogin(page: Page) {
  const email = `e2e-mcp-${Date.now()}@example.com`;
  const password = 'Correct-Horse-Battery-Staple-99!';

  await page.goto('/register');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/(daily|today|inbox)/, { timeout: 15000 });
}

async function mintWriteToken(page: Page): Promise<string> {
  await page.goto('/settings/integrations');
  await page.getByRole('button', { name: 'New token' }).click();
  await page.getByPlaceholder('e.g. Claude Desktop on laptop').fill('E2E MCP agent');
  await page.getByText('Read & write').click();
  await page.getByRole('button', { name: 'Create token' }).click();
  const secret = page.getByRole('textbox', { name: 'API tokens' });
  await expect(secret).toHaveValue(/^plnr_/);
  const raw = await secret.inputValue();

  const panel = page.getByRole('region', { name: 'Connect an AI agent' });
  await expect(panel).toContainText(`Bearer ${raw}`);
  await expect(panel).toContainText('/api/v1/mcp');
  return raw;
}

async function callMcp(agent: APIRequestContext, name: string, args: Record<string, string>): Promise<string> {
  const response = await agent.post(`${API_URL}/mcp`, {
    headers: { Accept: ACCEPT },
    data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
  });
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.error).toBeUndefined();
  const text: string = body.result.content[0].text;
  expect(body.result.isError, text).not.toBe(true);
  return text;
}

test.describe('MCP server', () => {
  test.beforeEach(async ({ page }) => {
    await registerAndLogin(page);
  });

  test('a task created through MCP appears in an open Inbox without a reload', async ({ page }) => {
    const rawToken = await mintWriteToken(page);

    // Client-side navigation keeps the socket connected; a reload would race
    // the agent's write and could pass by fetching instead of syncing.
    await page.getByRole('link', { name: 'Inbox', exact: true }).first().click();
    await expect(page).toHaveURL(/\/inbox/);
    await expect(page.getByText('Filed via MCP')).toHaveCount(0);

    const agent = await request.newContext({
      ignoreHTTPSErrors: true,
      extraHTTPHeaders: { Authorization: `Bearer ${rawToken}` },
    });
    try {
      const text = await callMcp(agent, 'create_task', { title: 'Filed via MCP' });
      expect(text).toMatch(/^Created - \[ \] Filed via MCP/);
      await expect(page.getByText('Filed via MCP')).toBeVisible();
    } finally {
      await agent.dispose();
    }
  });

  test.describe('Status moves', () => {
    test.use({ viewport: { width: 1600, height: 720 } });

    test('MCP moves Ideas tasks to Backlog and Fazendo on the open Kanban board', async ({ page }) => {
      const token = await test.step('Mint a write token for the disposable account', () => mintWriteToken(page));
      const agent = await request.newContext({
        ignoreHTTPSErrors: true,
        extraHTTPHeaders: { Authorization: `Bearer ${token}` },
      });

      async function create(path: string, data: Record<string, string>): Promise<{ id: string }> {
        const response = await agent.post(`${API_URL}${path}`, { data });
        expect(response.status(), `POST ${path}`).toBe(201);
        return response.json();
      }

      try {
        const { collection, ideas, backlog, fazendo, tasks } = await test.step('Seed bulletplanner.org and two Ideas tasks', async () => {
          const preferences = await agent.patch(`${API_URL}/preferences`, { data: { fullWidth: true } });
          expect(preferences.status()).toBe(200);
          const collection = await create('/collections', { name: 'bulletplanner.org', color: '#adb9c1' });
          const [backlog, ideas, fazendo]: { id: string }[] =
            await (await agent.get(`${API_URL}/collections/${collection.id}/statuses`)).json();
          for (const [status, name] of [[ideas, 'Ideas'], [fazendo, 'Fazendo']] as const) {
            const renamed = await agent.patch(`${API_URL}/statuses/${status.id}`, { data: { name } });
            expect(renamed.status(), `Rename a default status to ${name}`).toBe(200);
          }

          const tasks = [];
          for (const title of ['Draft an onboarding guide', 'Review the publishing workflow']) {
            const { id } = await create('/tasks', { title, collectionId: collection.id });
            const response = await agent.patch(`${API_URL}/tasks/${id}/move`, {
              data: {
                parentTaskId: null,
                statusId: ideas.id,
                scope: { kind: 'status', collectionId: collection.id, statusId: ideas.id },
                position: tasks.length,
              },
            });
            expect(response.status(), `Assign ${title} to Ideas`).toBe(200);
            tasks.push({ id, title });
          }
          return { collection, ideas, backlog, fazendo, tasks };
        });

        const ideasColumn = statusColumn(page, ideas.id);
        const backlogColumn = statusColumn(page, backlog.id);
        const fazendoColumn = statusColumn(page, fazendo.id);
        const [guide, workflow] = tasks;
        await test.step('Open the Kanban board and see both cards in Ideas', async () => {
          await openBoard(page, collection.id);
          await expect(ideasColumn.getByRole('heading', { name: 'Ideas', exact: true })).toBeVisible();
          await expect(backlogColumn.getByRole('heading', { name: 'Backlog', exact: true })).toBeVisible();
          await expect(fazendoColumn.getByRole('heading', { name: 'Fazendo', exact: true })).toBeVisible();
          for (const { title } of tasks) {
            await expect(ideasColumn.getByText(title, { exact: true })).toBeVisible();
          }
          await test.info().attach('Ideas before the MCP moves', {
            body: await page.screenshot(),
            contentType: 'image/png',
          });
        });

        const navigations: string[] = [];
        page.on('framenavigated', (frame) => {
          if (frame === page.mainFrame()) navigations.push(frame.url());
        });
        const query = '#bulletplanner.org & status:Ideas';
        await test.step(`Find both Ideas tasks via filter_tasks: ${query}`, async () => {
          const lines = (await callMcp(agent, 'filter_tasks', { query })).split('\n');
          expect(lines).toHaveLength(2);
          for (const { id, title } of tasks) {
            const line = lines.find((line) => line.endsWith(`id:${id}`));
            expect(line).toContain(title);
            expect(line).toMatch(/(?:^|\s)status:Ideas(?:\s|$)/);
          }
        });

        await test.step('Move the guide to Backlog via MCP and see it there without reloading', async () => {
          expect(await callMcp(agent, 'update_task', { id: guide.id, status: 'Backlog' })).toContain(`Updated - [ ] ${guide.title}`);
          await expect(backlogColumn.getByText(guide.title, { exact: true })).toBeInViewport();
          await expect(ideasColumn.getByText(guide.title, { exact: true })).toHaveCount(0);
          await expect(ideasColumn.getByText(workflow.title, { exact: true })).toBeInViewport();
          expect(navigations).toEqual([]);
        });

        await test.step('Move the workflow to Fazendo via MCP and see it there without reloading', async () => {
          expect(await callMcp(agent, 'update_task', { id: workflow.id, status: fazendo.id })).toContain(`Updated - [ ] ${workflow.title}`);
          await expect(fazendoColumn.getByText(workflow.title, { exact: true })).toBeInViewport();
          await expect(ideasColumn.getByText(workflow.title, { exact: true })).toHaveCount(0);
          await expect(backlogColumn.getByText(guide.title, { exact: true })).toBeInViewport();
          expect(navigations).toEqual([]);
          await test.info().attach('Backlog and Fazendo after the MCP moves', {
            body: await page.screenshot(),
            contentType: 'image/png',
          });
        });

        await test.step('Confirm the Ideas filter no longer finds either moved task', async () => {
          expect(await callMcp(agent, 'filter_tasks', { query })).toBe('No tasks match.');
        });
      } finally {
        await agent.dispose();
      }
    });
  });
});
