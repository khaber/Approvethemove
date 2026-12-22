import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';

// axe can't judge text over gradients, so it reports most text on the product
// pages as "undecided". This measures those pages from the rendered pixels.
const PAGES = ['/', '/flow/', '/split/', '/chat/', '/converter/', '/units/', '/QatariCards/', '/GlucoRelay/'];

const luminance = (rgb) => {
  const [r, g, b] = rgb.map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (one, two) => {
  const [light, dark] = [luminance(one), luminance(two)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
};

test('the measurement tells bad contrast from good', () => {
  expect(ratio([153, 153, 153], [255, 255, 255])).toBeCloseTo(2.85, 1);
  expect(ratio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 1);
});

for (const colorScheme of ['dark', 'light']) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme, bypassCSP: true, contextOptions: { reducedMotion: 'reduce' } });

    for (const url of PAGES) {
      test(`${url} text meets AA on its real background`, async ({ page }) => {
        await page.goto(url, { waitUntil: 'load' });
        const texts = await page.evaluate(() => {
          document.querySelectorAll('details').forEach((item) => { item.open = true; });
          const found = [];
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const node = walker.currentNode;
            const parent = node.parentElement;
            if (!node.data.trim() || parent.closest('[aria-hidden=true], script, style, noscript, dialog, .skip-link, .back-to-top')) continue;
            const style = getComputedStyle(parent);
            // Gradient text is painted by its background: measure every stop.
            const painted = style.webkitTextFillColor === 'rgba(0, 0, 0, 0)' ? style.backgroundImage : style.color;
            const colors = [...painted.matchAll(/rgba?\(([^)]+)\)/g)].map((match) => match[1].split(',').map(Number));
            if (!colors.length) throw new Error(`cannot read the colour of "${node.data.trim()}": ${painted}`);
            let opacity = 1;
            for (let item = parent; item; item = item.parentElement) opacity *= Number(getComputedStyle(item).opacity);
            const range = document.createRange();
            range.selectNodeContents(node);
            const size = parseFloat(style.fontSize);
            for (const box of [...range.getClientRects()].slice(0, 3)) {
              if (box.width < 3 || box.height < 3) continue;
              for (const color of colors) found.push({
                text: node.data.trim().slice(0, 40), color: color.slice(0, 3), opacity: opacity * (color[3] ?? 1),
                x: box.x + scrollX, y: box.y + scrollY, width: box.width, height: box.height,
                needed: size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5,
              });
            }
          }
          return found;
        });
        await page.addStyleTag({
          content: '*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important; backdrop-filter: none !important; } .hero h1 .accent { background: none !important; filter: none !important; }',
        });
        const image = PNG.sync.read(await page.screenshot({ fullPage: true, animations: 'disabled' }));

        const low = [];
        for (const item of texts) {
          let worst = 21;
          for (let across = 0; across <= 8; across += 1) {
            for (let down = 0; down <= 3; down += 1) {
              const x = Math.min(image.width - 1, Math.max(0, Math.round(item.x + (item.width * across) / 8)));
              const y = Math.min(image.height - 1, Math.max(0, Math.round(item.y + (item.height * down) / 3)));
              const at = (y * image.width + x) * 4;
              const behind = [...image.data.subarray(at, at + 3)];
              worst = Math.min(worst, ratio(item.color.map((value, index) => value * item.opacity + behind[index] * (1 - item.opacity)), behind));
            }
          }
          if (worst < item.needed) low.push(`${worst.toFixed(2)} of ${item.needed}: ${item.text}`);
        }
        expect(texts.length).toBeGreaterThan(30);
        expect(low).toEqual([]);
      });
    }
  });
}
