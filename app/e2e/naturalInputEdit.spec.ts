import type { Page, Request } from '@playwright/test';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';
import { chooseView } from './fixtures/view';
import { setGroupBy, uniqueName } from './specs/board/helpers';
import type { ApiCollection, ApiTask, LabelSummary } from '../src/types/api';

test.use({ storageState: STORAGE_STATE_PATH });

let collection: ApiCollection;
let house: LabelSummary;
let rent: ApiTask;

test.beforeEach(async ({ api }) => {
  await api.patch('/preferences', { locale: 'en', timeZone: 'UTC', dateDisplayFormat: 'numeric' });
  collection = await api.createCollection({ name: uniqueName('Edits'), color: '#65788a' });
  house = await api.post<LabelSummary>('/labels', { name: typedName('house'), color: '#65788a' });
  rent = await api.post<ApiTask>('/tasks', { title: 'pay rent', collectionId: collection.id, labelIds: [house.id] });
});

test.afterEach(async ({ api }) => {
  await api.deleteCollection(collection.id);
});

/** A name that can be typed after '#' or '@'. */
const typedName = (prefix: string) => uniqueName(prefix).replace('-', '_');

function tomorrow(): { iso: string; label: string } {
  const iso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [, month, day] = iso.split('-');
  return { iso, label: `${month}/${day}` };
}

const taskRow = (page: Page, { id }: ApiTask) => page.locator(`.task-item[data-task-id="${id}"]`);
const titleField = (page: Page) => page.getByRole('textbox', { name: 'Task title' });
const slots = (page: Page) => page.getByRole('group', { name: 'Recognized in the text' });

/** Opens the title of a row and types at its end. */
async function typeAtTheEndOf(page: Page, task: ApiTask, text: string): Promise<void> {
  await taskRow(page, task).focus();
  await page.keyboard.press('Shift+Enter');
  await expect(titleField(page)).toBeFocused();
  await page.keyboard.type(text);
}

/** Bodies of the updates of `task` sent from here on. */
function updatesOf(page: Page, task: ApiTask): unknown[] {
  const bodies: unknown[] = [];
  page.on('request', (request: Request) => {
    if (request.method() === 'PATCH' && request.url().includes(`/tasks/${task.id}`)) bodies.push(request.postDataJSON());
  });
  return bodies;
}

test('a date and a tag typed into a title light their slots and land on the row', async ({ api, page }) => {
  await page.goto(`/collection/${collection.id}`);
  const updates = updatesOf(page, rent);
  const tag = typedName('bills');
  await typeAtTheEndOf(page, rent, ` tomorrow #${tag}`);

  const { iso, label } = tomorrow();
  await expect(page.locator('mark')).toHaveText(['tomorrow', `#${tag}`]);
  await expect(slots(page)).toContainText(label);
  await expect(slots(page)).toContainText(tag);
  await page.keyboard.press('Enter');

  const row = taskRow(page, rent);
  for (const text of ['pay rent', label, tag, house.name]) await expect(row).toContainText(text);
  await expect(row).not.toContainText('tomorrow');
  expect(updates).toEqual([{ title: 'pay rent', dueDate: iso, labelIds: [house.id, expect.any(String)] }]);

  await page.reload();
  for (const text of ['pay rent', label, tag, house.name]) await expect(row).toContainText(text);
  const { task: { labels } } = await api.get<{ task: { labels: LabelSummary[] } }>(`/tasks/${rent.id}`);
  expect(labels.map(({ name }) => name).sort()).toEqual([house.name, tag].sort());
});

test('an edit that only changes words sends only the title', async ({ api, page }) => {
  await api.patch(`/tasks/${rent.id}`, { title: 'pay rent on friday' });
  await page.goto(`/collection/${collection.id}`);
  const updates = updatesOf(page, rent);
  await typeAtTheEndOf(page, rent, ' and power');
  await expect(slots(page)).toHaveCount(0);
  await page.keyboard.press('Enter');

  await expect(taskRow(page, rent)).toContainText('pay rent on friday and power');
  expect(updates).toEqual([{ title: 'pay rent on friday and power' }]);
});

test('a typed collection takes the row out of the list', async ({ api, page }) => {
  const name = typedName('work');
  const other = await api.createCollection({ name, color: '#65788a' });
  await page.goto(`/collection/${collection.id}`);
  await typeAtTheEndOf(page, rent, ` @${name}`);
  await expect(page.locator('mark')).toHaveText([`@${name}`]);
  await page.keyboard.press('Enter');
  await expect(taskRow(page, rent)).toHaveCount(0);

  await page.goto(`/collection/${other.id}`);
  await expect(taskRow(page, rent)).toContainText('pay rent');
  await expect(taskRow(page, rent)).toContainText(house.name);
  await api.deleteCollection(other.id);
});

test('a tag typed into a Daily title joins the tags that Daily does not load', async ({ api, page }) => {
  await api.patch(`/tasks/${rent.id}`, { dueDate: new Date().toISOString().slice(0, 10) });
  await page.goto('/daily/list');
  const tag = typedName('bills');
  await typeAtTheEndOf(page, rent, ` #${tag}`);
  await expect(slots(page)).toContainText(tag);
  await page.keyboard.press('Enter');

  await expect(taskRow(page, rent)).toContainText(tag);
  const { task: { labels } } = await api.get<{ task: { labels: LabelSummary[] } }>(`/tasks/${rent.id}`);
  expect(labels.map(({ name }) => name).sort()).toEqual([house.name, tag].sort());
});

test('a notebook column gives way to a typed priority', async ({ page }) => {
  await page.goto(`/collection/${collection.id}`);
  await chooseView(page, { layout: 'Columns', style: 'Notebook' });
  await setGroupBy(page, 'Priority');
  const cardIn = (priority: number) => page.locator(`[data-column-id="priority:${priority}"] [data-task-id="${rent.id}"]`);
  await expect(cardIn(4)).toBeVisible();
  await typeAtTheEndOf(page, rent, ' !!');
  await page.keyboard.press('Enter');
  await expect(cardIn(2)).toContainText('pay rent');
  await expect(cardIn(4)).toHaveCount(0);
});

test('a click under the icon row lands where it was aimed, and saves the title', async ({ api, page }) => {
  const below = await api.createTask({ title: 'call ana', collectionId: collection.id, orderValue: 9000 });
  await page.goto(`/collection/${collection.id}`);
  await typeAtTheEndOf(page, rent, ' tomorrow');
  await expect(slots(page)).toBeVisible();

  const box = (await taskRow(page, below).boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(100);
  await page.mouse.up();
  await expect(slots(page)).toHaveCount(0);
  await expect(taskRow(page, rent)).toContainText(tomorrow().label);
  await expect(page.getByRole('menu')).toBeVisible();
});

test('the title of the detail panel saves a date and a tag next to the tags of the task', async ({ api, page }) => {
  await page.goto(`/collection/${collection.id}?task=${rent.id}`);
  const panel = page.getByRole('complementary', { name: 'Task details' });
  const title = panel.getByRole('textbox', { name: 'Title' });
  const tag = typedName('bills');
  await title.click();
  await page.keyboard.press('End');
  await page.keyboard.type(` tomorrow #${tag}`);
  await expect(slots(page)).toBeVisible();
  await page.keyboard.press('Enter');

  await expect(title).toHaveText('pay rent');
  for (const text of [tomorrow().label, tag, house.name]) await expect(taskRow(page, rent)).toContainText(text);
  const { task: { labels } } = await api.get<{ task: { labels: LabelSummary[] } }>(`/tasks/${rent.id}`);
  expect(labels.map(({ name }) => name).sort()).toEqual([house.name, tag].sort());

  await title.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' today');
  await panel.getByRole('radio', { name: 'Only tasks' }).click();
  await expect(panel.getByRole('radio', { name: 'Only tasks' })).toBeChecked();
  await expect(title).toHaveText('pay rent');
});
