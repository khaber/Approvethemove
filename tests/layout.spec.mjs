import { expect, test } from '@playwright/test';
import { pages } from '../tools/site.mjs';

// On phones the app page header is one centred column. A desktop grid rule once
// pushed the title to the right edge there, and nothing noticed.
for (const width of [320, 390, 700]) {
  test(`app page headers are centred at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    const offCentre = [];
    let checked = 0;
    for (const { url } of pages()) {
      await page.goto(url, { waitUntil: 'load' });
      const items = await page.evaluate(() => {
        const title = document.querySelector('.app-hero h1');
        if (!title) return [];
        const text = document.createRange();
        text.selectNodeContents(title);
        const middle = (box) => box.left + box.width / 2 - document.documentElement.clientWidth / 2;
        return [
          ['title', middle(text.getBoundingClientRect())],
          ...[...document.querySelectorAll('.app-hero .container > *')].map((item) => [item.className || item.tagName, middle(item.getBoundingClientRect())]),
        ];
      });
      if (items.length) checked += 1;
      for (const [name, distance] of items) {
        if (Math.abs(distance) > 3) offCentre.push(`${url} ${name} is ${Math.round(distance)}px off`);
      }
    }
    expect(checked).toBeGreaterThanOrEqual(7);
    expect(offCentre).toEqual([]);
  });
}

// The "App Store" label once lay over long app names on the home page.
test('status labels never cover an app name', async ({ page }) => {
  await page.goto('/', { waitUntil: 'load' });
  const covered = [];
  for (const width of [320, 360, 390, 768, 1024, 1180, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const names = await page.evaluate(() => [...document.querySelectorAll('.app-card')].filter((card) => {
      const label = card.querySelector('.card-status').getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(card.querySelector('h3'));
      return [...text.getClientRects()].some((line) => line.right + 4 > label.left && line.left < label.right && line.top < label.bottom && line.bottom > label.top);
    }).map((card) => card.querySelector('h3').textContent));
    covered.push(...names.map((name) => `${name} at ${width}px`));
  }
  expect(await page.locator('.app-card').count()).toBe(7);
  expect(covered).toEqual([]);
});
