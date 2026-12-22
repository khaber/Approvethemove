import { expect, test } from '@playwright/test';
import { pages } from '../tools/site.mjs';

// The site has no trackers, so there is nothing to ask consent for and nothing
// for Global Privacy Control to switch off. These tests keep it that way: if a
// third-party request, cookie or new storage key ever appears, they fail, and a
// consent step has to be designed first.
const FUNCTIONAL_KEYS = ['atm-motion', 'atm-theme'];

for (const gpc of [false, true]) {
  test.describe(gpc ? 'with Global Privacy Control' : 'without Global Privacy Control', () => {
    test.use({ extraHTTPHeaders: gpc ? { 'Sec-GPC': '1' } : {} });

    for (const { name, url } of pages()) {
      test(`${name} contacts nobody else and stores nothing`, async ({ page, context, baseURL }) => {
        const outside = [];
        const problems = [];
        page.on('request', (request) => {
          if (!request.url().startsWith(baseURL) && !request.url().startsWith('data:')) outside.push(request.url());
        });
        page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
        page.on('pageerror', (error) => problems.push(error.message));
        if (gpc) {
          await page.addInitScript(() =>
            Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }));
        }

        await page.goto(url, { waitUntil: 'load' });
        if (gpc) expect(await page.evaluate(() => navigator.globalPrivacyControl)).toBe(true);
        await page.evaluate(async () => {
          document.querySelectorAll('img[loading=lazy]').forEach((image) => { image.loading = 'eager'; });
          window.scrollTo(0, document.body.scrollHeight);
          await document.fonts.ready;
        });
        await page.waitForLoadState('networkidle');

        expect(outside).toEqual([]);
        expect(problems, 'console errors, including anything the CSP blocked').toEqual([]);
        expect(await context.cookies()).toEqual([]);
        expect(await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)])).toEqual([]);
      });
    }
  });
}

test('only the two display choices are ever stored, and only after a click', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-theme-toggle]').click();
  await page.locator('.footer .motion-toggle').click();
  expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual(FUNCTIONAL_KEYS);
});

test('the policy really blocks third-party and injected code', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const blocked = [];
    document.addEventListener('securitypolicyviolation', (event) => blocked.push(event.effectiveDirective));
    const inline = document.createElement('script');
    inline.textContent = 'window.injected = true';
    document.head.append(inline);
    const remote = document.createElement('script');
    remote.src = 'https://example.com/tracker.js';
    document.head.append(remote);
    await fetch('https://example.com/collect').catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 200));
    return { blocked, injected: Boolean(window.injected) };
  });
  expect(result.injected).toBe(false);
  expect(result.blocked).toEqual(expect.arrayContaining(['script-src-elem', 'connect-src']));
});

test('both webfonts load from this site', async ({ page }) => {
  await page.goto('/');
  const loaded = await page.evaluate(async () => {
    await Promise.all([document.fonts.load("16px 'Manrope'"), document.fonts.load("600 40px 'Newsreader'")]);
    return [...document.fonts].filter((font) => font.status === 'loaded').map((font) => font.family.replace(/["']/g, ''));
  });
  expect(loaded.sort()).toEqual(['Manrope', 'Newsreader']);
});
