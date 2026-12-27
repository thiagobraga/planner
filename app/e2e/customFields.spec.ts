import type { Locator, Page } from '@playwright/test';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';
import type { CustomField } from '../src/contracts/customField';

test.use({ storageState: STORAGE_STATE_PATH });

const SHOTS = 'dist/screenshots/custom-fields';
const TASK = 'Ship custom fields';

const PULL_REQUEST = 'https://github.com/org/repo/pull/649';
const BRANCH = 'https://github.com/org/repo/tree/feat/task-custom-fields';
const DESIGN = 'https://design.penpot.app/#/workspace/login';

async function createField(page: Page, field: { name: string; icon: string; template?: string; value: string; url?: string }) {
  const panel = page.getByRole('complementary', { name: 'Task details' });
  await panel.getByRole('button', { name: 'Add field' }).click();
  await page.getByRole('button', { name: 'Create field' }).click();

  const definition = page.getByRole('form', { name: 'Create field' });
  await definition.getByRole('textbox', { name: 'Name' }).fill(field.name);
  await definition.getByRole('group', { name: 'Icon' }).getByRole('button', { name: field.icon }).click();
  await definition.getByRole('combobox', { name: 'Available in' }).selectOption('collection');
  if (field.template) await definition.getByRole('textbox', { name: 'Link template' }).fill(field.template);
  await definition.getByRole('button', { name: 'Save' }).click();

  const value = page.getByRole('form', { name: field.name });
  await value.getByRole('textbox', { name: 'Value' }).fill(field.value);
  if (field.url) await value.getByRole('textbox', { name: 'Link' }).fill(field.url);
  await value.getByRole('button', { name: 'Save' }).click();
  await expect(value).toBeHidden();
}

test('custom fields show as chips whose links open without opening the task', async ({ api, page, context }) => {
  const collection = await api.createCollection({ name: `Custom fields ${Date.now()}`, color: '#c9483b' });
  try {
    await context.route(/github\.com|penpot\.app/, (route) => route.fulfill({ body: 'external page' }));
    const task = await api.createTask({ title: TASK, collectionId: collection.id });
    await page.goto(`/collection/${collection.id}?task=${task.id}`);

    await createField(page, { name: 'PR', icon: 'Pull request', template: 'https://github.com/org/repo/pull/{value}', value: '649' });
    await createField(page, { name: 'Branch', icon: 'Branch', template: 'https://github.com/org/repo/tree/{value}', value: 'feat/task-custom-fields' });
    await createField(page, { name: 'Penpot Design', icon: 'Design', value: 'Login screen', url: DESIGN });

    const panel = page.getByRole('complementary', { name: 'Task details' });
    await expect(panel.getByRole('link', { name: /PR.*649/ })).toHaveAttribute('href', PULL_REQUEST);
    await expect(panel.getByRole('link', { name: /Branch/ })).toHaveAttribute('href', BRANCH);
    await expect(panel.getByRole('link', { name: /Penpot Design/ })).toHaveAttribute('href', DESIGN);
    await page.screenshot({ path: `${SHOTS}/panel-desktop.png` });

    await page.goto(`/collection/${collection.id}`);
    const rowLink = page.getByRole('main').getByRole('link', { name: /PR.*649/ });
    await expect(rowLink).toHaveAttribute('href', PULL_REQUEST);
    await page.screenshot({ path: `${SHOTS}/list-desktop.png` });

    const [opened] = await Promise.all([context.waitForEvent('page'), rowLink.click()]);
    expect(opened.url()).toBe(PULL_REQUEST);
    await opened.close();
    await expect(page).toHaveURL(new RegExp(`/collection/${collection.id}$`));
    await expect(panel).toBeHidden();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(rowLink).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: `${SHOTS}/list-390.png` });

    await page.goto(`/collection/${collection.id}?task=${task.id}`);
    const sheet = page.getByRole('dialog', { name: 'Task details' });
    await expect(sheet.getByRole('link', { name: /Penpot Design/ })).toBeVisible();
    const row = sheet.getByRole('definition').filter({ has: page.getByRole('link', { name: /Penpot Design/ }) });
    expect((await row.boundingBox())?.height, 'three fields on three 24px lines').toBeCloseTo(72, 1);
    await page.screenshot({ path: `${SHOTS}/panel-390.png` });
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('a value changed, cleared or deleted in one tab updates the other', async ({ api, page, context }) => {
  const collection = await api.createCollection({ name: `Custom fields sync ${Date.now()}`, color: '#c9483b' });
  try {
    const task = await api.createTask({ title: TASK, collectionId: collection.id });
    const field = await api.post<CustomField>('/custom-fields', { name: 'PR', icon: 'pull-request', collectionId: collection.id });
    const watcher = await context.newPage();
    await watcher.goto(`/collection/${collection.id}`);
    await expect(watcher.getByText(TASK, { exact: true })).toBeVisible();
    // Clicks in a page behind another one take about two seconds each.
    await page.bringToFront();
    await page.goto(`/collection/${collection.id}?task=${task.id}`);

    const panel = page.getByRole('complementary', { name: 'Task details' });
    await panel.getByRole('button', { name: 'Add field' }).click();
    await page.getByRole('list', { name: 'Fields' }).getByRole('button', { name: 'PR' }).click();
    await page.getByRole('textbox', { name: 'Value' }).fill('649');
    await page.getByRole('button', { name: 'Save' }).click();
    const watched = watcher.getByRole('main').locator('.field-chip');
    await expect(watched).toHaveText(/PR\s*649/);

    await panel.getByRole('button', { name: 'Edit PR' }).click();
    await page.getByRole('textbox', { name: 'Value' }).fill('650');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(watched).toHaveText(/PR\s*650/);

    await api.patch<CustomField>(`/custom-fields/${field.id}`, { name: 'Pull request' });
    await expect(watched).toHaveText(/Pull request\s*650/);

    await panel.getByRole('button', { name: 'Edit Pull request' }).click();
    await page.getByRole('button', { name: 'Clear value' }).click();
    await expect(watched).toHaveCount(0);
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('several values of one field are added, changed and cleared one by one, and the other tab follows', async ({ api, page, context }) => {
  const collection = await api.createCollection({ name: `Custom field values ${Date.now()}`, color: '#c9483b' });
  try {
    const task = await api.createTask({ title: TASK, collectionId: collection.id });
    await api.post<CustomField>('/custom-fields', { name: 'PR', icon: 'pull-request', color: '#7dbfb2', collectionId: collection.id, linkTemplate: 'https://github.com/org/repo/pull/{value}' });
    const watcher = await context.newPage();
    await watcher.goto(`/collection/${collection.id}`);
    await expect(watcher.getByText(TASK, { exact: true })).toBeVisible();
    const watched = watcher.getByRole('main').locator('.field-chip');
    await page.bringToFront();
    await page.goto(`/collection/${collection.id}?task=${task.id}`);

    const panel = page.getByRole('complementary', { name: 'Task details' });
    for (const value of ['690', '688', '701']) {
      await panel.getByRole('button', { name: 'Add field' }).click();
      await page.getByRole('list', { name: 'Fields' }).getByRole('button', { name: 'PR' }).click();
      await page.getByRole('textbox', { name: 'Value' }).fill(value);
      await page.getByRole('button', { name: 'Save' }).click();
      await expect(panel.getByRole('link', { name: `PR ${value}` })).toHaveAttribute('href', `https://github.com/org/repo/pull/${value}`);
    }
    await expect(watched).toHaveText([/690/, /688/, /701/]);
    await page.screenshot({ path: `${SHOTS}/several-desktop.png` });

    await panel.getByRole('button', { name: 'Edit PR 688' }).click();
    await page.getByRole('textbox', { name: 'Value' }).fill('689');
    await page.screenshot({ path: `${SHOTS}/several-edit-desktop.png` });
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(watched).toHaveText([/690/, /689/, /701/]);
    await panel.getByRole('button', { name: 'Edit PR 701' }).click();
    await page.getByRole('button', { name: 'Clear value' }).click();
    await expect(watched).toHaveText([/690/, /689/]);
    await expect(panel.locator('.field-chip')).toHaveText([/690/, /689/]);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    const sheet = page.getByRole('dialog', { name: 'Task details' });
    await expect(sheet.locator('.field-chip')).toHaveText([/690/, /689/]);
    await page.screenshot({ path: `${SHOTS}/several-panel-390.png` });
    await page.goto(`/collection/${collection.id}`);
    await expect(page.getByRole('main').locator('.field-chip')).toHaveText([/690/, /689/]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: `${SHOTS}/several-list-390.png` });
  } finally {
    await api.deleteCollection(collection.id);
  }
});

test('a field color tints its chips, picked on desktop and removed on a phone', async ({ api, page }) => {
  const collection = await api.createCollection({ name: `Custom field color ${Date.now()}`, color: '#c9483b' });
  try {
    const task = await api.createTask({ title: TASK, collectionId: collection.id });
    const field = await api.post<CustomField>('/custom-fields', { name: 'PR', icon: 'pull-request', collectionId: collection.id });
    await api.put(`/tasks/${task.id}/fields/${field.id}`, { value: '649' });
    const nameTint = (chip: Locator) => chip.getByText('PR', { exact: true }).evaluate((name) => getComputedStyle(name.parentElement!).backgroundColor);
    const borders = (chip: Locator) => chip.getByText('PR', { exact: true }).evaluate((name) => {
      const half = name.parentElement!;
      const value = getComputedStyle(half.nextElementSibling!);
      return { name: getComputedStyle(half).borderTopColor, value: [value.borderTopColor, value.borderRightColor, value.borderBottomColor] };
    });
    const openFieldForm = async (panel: Locator) => {
      await panel.getByRole('button', { name: 'Edit PR' }).click();
      await page.getByRole('button', { name: 'Edit field' }).click();
    };

    await page.goto(`/collection/${collection.id}?task=${task.id}`);
    const row = page.getByRole('main').locator('.field-chip');
    const neutral = await nameTint(row);
    const panel = page.getByRole('complementary', { name: 'Task details' });
    await openFieldForm(panel);
    await page.getByRole('button', { name: 'Color No color' }).click();
    const picker = page.getByRole('dialog', { name: 'Change color' });
    await picker.getByRole('button', { name: 'Apply #7dbfb2' }).first().click();
    await page.screenshot({ path: `${SHOTS}/color-picker-desktop.png` });
    await page.keyboard.press('Escape');
    await expect(picker).toBeHidden();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => nameTint(row)).not.toBe(neutral);
    const tinted = await nameTint(row);
    expect(await nameTint(panel.locator('.field-chip'))).toBe(tinted);
    for (const chip of [row, panel.locator('.field-chip')]) {
      const { name, value } = await borders(chip);
      expect(value).toEqual([name, name, name]);
    }
    await page.screenshot({ path: `${SHOTS}/color-desktop.png` });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    const sheet = page.getByRole('dialog', { name: 'Task details' });
    expect(await nameTint(sheet.locator('.field-chip'))).toBe(tinted);
    await openFieldForm(sheet);
    await sheet.getByRole('button', { name: 'Color #7dbfb2' }).click();
    await sheet.getByRole('dialog', { name: 'Change color' }).getByRole('button', { name: 'Apply #d56b64' }).first().click();
    await expect(sheet.getByRole('button', { name: 'Color #d56b64' })).toBeAttached();
    await page.screenshot({ path: `${SHOTS}/color-picker-390.png` });
    await page.keyboard.press('Escape');
    await sheet.getByRole('button', { name: 'Remove color' }).click();
    await sheet.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => nameTint(sheet.locator('.field-chip'))).toBe(neutral);
  } finally {
    await api.deleteCollection(collection.id);
  }
});
