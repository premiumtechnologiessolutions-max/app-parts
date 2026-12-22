// Tries dist/demo as a visitor would, with the headers it will be served with: an order goes from the customer to the
// shop and back, and the admin's side opens. Usage: npm run demo:build && npm run test:demo, or BASE_URL=… to try one
// that is already on the internet.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../../', import.meta.url)),
  shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml' },
  script = new Set(['.js', '.mjs']),
  [{ headers }] = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8')).headers;
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost'),
    path = pathname === '/' ? '/index.html' : pathname;
  for (const { key, value } of headers) res.setHeader(key, value);
  try {
    const body = await readFile(join(root, 'dist/demo', path));
    res.setHeader(
      'Content-Type',
      script.has(extname(path)) ? 'text/javascript' : (types[extname(path)] ?? 'image/webp'),
    );
    res.end(body);
  } catch {
    res.statusCode = 404;
    res.end();
  }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = process.env.BASE_URL ?? `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }),
  errors = [];
try {
  const page = await (
    await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  ).newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  page.on('response', r => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  page.on('requestfailed', r => errors.push(`failed ${r.url()}`));
  const side = name => page.frameLocator(`iframe[name=${name}]`),
    turn = name => page.locator(`[data-side=${name}]`).click(),
    snap = name => shots && page.screenshot({ path: `${shots}/${name}.png` });
  await page.goto(base);
  const driver = side('driver');
  await driver.locator('.bay .btn').waitFor({ timeout: 60000 });
  await snap('home');

  // A car, and the first line in its book. Coming back works though the address bar never moves.
  await driver.locator('.bay .btn').click();
  for (const name of ['تويوتا', 'كورولا', '2016'])
    await driver.getByRole('link', { name, exact: true }).first().click();
  await driver.locator('#nick').waitFor();
  await page.evaluate(() => history.back());
  await driver.getByRole('link', { name: '2016', exact: true }).click();
  await driver.locator('form .btn.wide').click();
  await driver.locator('.mycar').waitFor();
  await driver.locator('#line').fill('غيرت زيت مبارح 84000 ب 45$');
  await driver.locator('[data-quick] .btn').click();
  await driver.locator('#remind label').first().click();
  await driver.locator('[data-entry] .btn.wide').click();
  await driver.locator('.booklog li').first().waitFor();
  await snap('book');

  // An order. Every photograph on the way was found.
  await driver.locator('.tabs a[href="/parts"]').click();
  await driver.locator('.finder input').fill('brakes');
  await driver.locator('.finder input').press('Enter');
  await driver.locator('a[href*="kind=brake_pads"]').first().click();
  await driver.locator('.partcard').first().click();
  await driver.locator('.buybar .btn').waitFor();
  await snap('part');
  await driver.locator('.buybar .btn').click();
  await driver.locator('#fullName').fill('زبون التجربة');
  await driver.locator('#phone').fill('70 123 456');
  await driver.locator('#governorate').selectOption('beirut');
  await driver.locator('#address').fill('الحمرا');
  await driver.locator('form .btn.wide').click();
  await driver.locator('.trip').first().waitFor();
  await page.locator('[data-side=shop].new').waitFor(); // the other side has news

  await turn('shop');
  const shop = side('shop');
  await shop.locator('.deskorder').first().waitFor();
  await shop.locator('[data-fee] input').first().fill('4');
  await snap('shop');
  await shop.locator('[data-fee] .btn').first().click();
  await shop.locator('.toast').waitFor();

  await turn('driver');
  await driver.locator('.tabs a[href="/orders"]').click();
  await driver.locator('.partrow').first().click();
  await driver.locator('[data-agree]').click();
  await driver.locator('[data-agree]').waitFor({ state: 'detached' });

  await turn('admin');
  const admin = side('admin');
  await admin.locator('.waitcard').first().waitFor();
  await snap('admin');
  await admin.locator('.waitcard[href="/admin/parts"]').first().click();
  await admin.locator('.partrow, .partlist li').first().waitFor();
  assert.deepEqual(errors, []);
  console.log(`The demo works at ${process.env.BASE_URL ?? 'dist/demo'}`);
} finally {
  await browser.close();
  server.close();
}
