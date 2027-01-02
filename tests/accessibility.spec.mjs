import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { pages } from '../tools/site.mjs';
import { openEveryAnswer } from './helpers.mjs';

const open = async (page, url) => {
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(openEveryAnswer);
};

for (const colorScheme of ['dark', 'light']) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } });

    for (const { name, url } of pages()) {
      test(`${name} has no axe violations`, async ({ page }) => {
        await open(page, url);
        const { violations, passes } = await new AxeBuilder({ page }).analyze();
        expect(passes.length, 'axe ran').toBeGreaterThan(20);
        expect(violations.map((item) => `${item.impact} ${item.id}: ${item.nodes[0].target}`)).toEqual([]);
      });
    }
  });
}

for (const { name, url } of pages()) {
  test(`${name} structure, languages and 320px reflow`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page, url);
    const found = await page.evaluate(() => {
      const levels = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((item) => Number(item.tagName[1]));
      const arabic = [];
      const cutOff = []; // the page hides sideways overflow, so scrollWidth alone can't show this
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const { data, parentElement } = walker.currentNode;
        if (!data.trim() || parentElement.closest('script, style, noscript')) continue;
        let scrolls = false;
        for (let item = parentElement; item !== document.body; item = item.parentElement) {
          scrolls ||= /auto|scroll/.test(getComputedStyle(item).overflowX);
        }
        const range = document.createRange();
        range.selectNodeContents(walker.currentNode);
        const outside = [...range.getClientRects()].some((box) => box.width > 1 && (box.right > innerWidth + 1 || box.left < -1));
        if (outside && !scrolls && !parentElement.closest('.skip-link, [aria-hidden=true]')) cutOff.push(data.trim());
        if (!/[\u0600-\u06ff]/.test(data)) continue;
        if (!parentElement.closest('[lang=ar][dir=rtl]')) arabic.push(data.trim());
      }
      for (const image of document.querySelectorAll('img[alt]')) {
        if (/^[\u0600-\u06ff]/.test(image.alt) && !image.closest('[lang=ar]')) arabic.push(image.alt);
      }
      return {
        h1: levels.filter((level) => level === 1).length,
        skipped: levels.filter((level, index) => index && level > levels[index - 1] + 1),
        landmarks: ['header', 'nav', 'main', 'footer'].filter((tag) => document.querySelectorAll(tag).length !== 1),
        language: document.documentElement.lang,
        arabicWithoutLang: arabic,
        cutOff,
        sideways: document.documentElement.scrollWidth - innerWidth,
        smallTargets: [...document.querySelectorAll('a, button, summary')].filter((item) => {
          const box = item.getBoundingClientRect();
          return box.width && getComputedStyle(item).display !== 'inline' && (box.width < 24 || box.height < 24);
        }).length,
      };
    });
    expect(found).toEqual({
      h1: 1, skipped: [], landmarks: [], language: name.endsWith('-ar.html') ? 'ar' : 'en', arabicWithoutLang: [], cutOff: [], sideways: 0, smallTargets: 0,
    });
  });
}

for (const url of ['/', '/flow/', '/chat/', '/GlucoRelay/', '/privacy/']) {
  for (const width of [1280, 320]) {
    test(`${url} at ${width}px never hides the focused item`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 700 });
      await page.goto(url);
      const hidden = [];
      let stops = 0;
      for (const key of ['Tab', 'Shift+Tab']) {
        if (key === 'Shift+Tab') await page.locator('.footer a').last().focus();
        for (let index = 0; index < 40; index += 1) {
          await page.keyboard.press(key);
          await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
          const stop = await page.evaluate(() => {
            const item = document.activeElement;
            if (item === document.body) return null;
            const box = item.getBoundingClientRect();
            const seen = [[0.1, 0.2], [0.5, 0.5], [0.9, 0.8], [0.5, 0.1], [0.5, 0.9]].some(([x, y]) => {
              const top = document.elementFromPoint(box.x + box.width * x, box.y + box.height * y);
              return top && (item.contains(top) || top.contains(item));
            });
            return { label: (item.ariaLabel ?? item.textContent).trim().slice(0, 40), seen, outline: parseFloat(getComputedStyle(item).outlineWidth) };
          });
          if (!stop) continue;
          stops += 1;
          if (!stop.seen || stop.outline < 2) hidden.push(`${key}: ${stop.label}`);
        }
      }
      expect(stops).toBeGreaterThan(20);
      expect(hidden).toEqual([]);
    });
  }
}

test('skip link moves to the main content', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
});

test('mobile menu closes with Escape and gives focus back', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/');
  const toggle = page.locator('[data-nav-toggle]');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toBeFocused();
});

test('screenshot viewer keeps focus inside and gives it back', async ({ page }) => {
  await page.goto('/flow/');
  const opener = page.locator('.screenshot-open').first();
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('dialog.lightbox')).toBeVisible();
  for (let index = 0; index < 4; index += 1) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement === document.body || Boolean(document.activeElement.closest('dialog')))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.lightbox')).toBeHidden();
  await expect(opener).toBeFocused();
});

test('everything that moves by itself can be paused, and stays paused', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  const chip = page.locator('.rotator-chip');
  const sky = () => page.evaluate(() => getComputedStyle(document.body, '::before').animationPlayState);
  await expect(chip).toHaveText('ATM Flow →');
  await page.clock.runFor(4000);
  await expect(chip).toHaveText('ATM Split →');
  expect(await sky()).toBe('running');

  await page.getByRole('button', { name: 'Pause animations' }).first().click();
  await page.mouse.move(0, 0);
  await page.clock.runFor(12000);
  await expect(chip).toHaveText('ATM Split →');
  expect(await sky()).toBe('paused');
  await expect(page.getByRole('button', { name: 'Play animations' })).toHaveCount(2);

  await page.goto('/flow/');
  expect(await sky()).toBe('paused');
  await page.getByRole('button', { name: 'Play animations' }).click();
  expect(await sky()).toBe('running');
});

test('reduced motion gets no carousel movement and no button', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('/');
  await page.clock.runFor(12000);
  await expect(page.locator('.rotator-chip')).toHaveText('ATM Flow →');
  await expect(page.locator('.motion-toggle')).toHaveCount(0);
});
