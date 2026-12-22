// The pictures of the app's shortcuts (a long press on its icon), drawn from the app's own icons.
// Run with the app up: node packages/assets/source/build_shortcuts.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:3000',
  out = new URL('../../../apps/web/public/img/shortcuts/', import.meta.url),
  pictures = { book: 'pen', roadside: 'triangle', lights: 'light', services: 'services' };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }),
  page = await browser.newPage({ viewport: { width: 192, height: 192 }, bypassCSP: true });
await page.goto(base);
for (const [file, name] of Object.entries(pictures)) {
  await page.evaluate(async icon => {
    const { icon: draw } = await import('/js/visuals.js');
    document.body.innerHTML = `<div id="s">${draw(icon)}</div>`;
    Object.assign(document.querySelector('#s').style, {
      position: 'fixed',
      inset: 0,
      display: 'grid',
      placeItems: 'center',
      background: 'var(--color-red)',
      color: 'var(--color-on-fill)',
    });
    Object.assign(document.querySelector('#s svg').style, { width: '104px', height: '104px' });
  }, name);
  await page.screenshot({ path: fileURLToPath(new URL(file + '.png', out)) });
}
await browser.close();
