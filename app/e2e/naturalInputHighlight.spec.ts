import type { Page } from '@playwright/test';
import { expect, STORAGE_STATE_PATH, test } from './fixtures/api';
import type { Preferences } from '../src/types/api';

test.use({ storageState: STORAGE_STATE_PATH });

const SENTENCE = 'review the yearly budget with anna every monday at 9am for 30min by fri #finance p1 and call Tomás';

/** The largest distance between a letter in the field and the same letter in the tint behind it. */
function largestOffset(page: Page): Promise<number> {
  return page.getByRole('textbox', { name: 'Task title' }).evaluate((field) => {
    const letters = (root: Element) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const rects: DOMRect[] = [];
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        for (let i = 0; i < node.length; i++) {
          const range = document.createRange();
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          rects.push(range.getBoundingClientRect());
        }
      }
      return rects;
    };
    const typed = letters(field);
    const tint = letters(field.previousElementSibling!);
    if (typed.length === 0 || typed.length !== tint.length) return Infinity;
    return Math.max(...typed.map((rect, i) => Math.max(Math.abs(rect.left - tint[i].left), Math.abs(rect.top - tint[i].top))));
  });
}

// The Playwright user is shared by every spec, so the font this one changes must not leak.
let originalFont: Preferences['font'];

test.beforeEach(async ({ api }) => {
  originalFont = (await api.get<Preferences>('/preferences')).font;
});

test.afterEach(async ({ api }) => {
  await api.patch('/preferences', { font: originalFont });
});

for (const font of ['lora', 'playpen', 'hubballi']) {
  test(`the tint sits behind the recognised words in ${font}, also when they wrap`, async ({ api, page }) => {
    await api.patch('/preferences', { font });
    await page.goto('/inbox');
    await expect(page.getByRole('textbox', { name: 'New task…' }).first()).toBeVisible();
    await page.locator('main').click({ position: { x: 260, y: 4 } });
    await page.keyboard.press('q');
    await page.keyboard.type(SENTENCE);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('mark')).toHaveCount(6);

    for (const width of [1280, 390, 340]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await largestOffset(page), `at ${width}px`).toBeLessThan(0.5);
    }
  });
}
