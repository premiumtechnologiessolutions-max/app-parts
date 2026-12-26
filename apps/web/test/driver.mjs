// Run on a seeded local test instance. No company is contacted.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:3000';
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw Error('Local only');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const c = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  const p = await c.newPage(),
    errors = [];
  p.on('pageerror', e => errors.push(e.message));
  const headers = { 'X-App-Parts': '1' };
  await c.request.post(base + '/v1/session', { headers });
  const car = (
    await (await c.request.get(base + '/v1/shop/vehicles/years?make=Toyota&model=Corolla')).json()
  ).data.find(x => x.year === 2016);
  assert.equal(
    (
      await c.request.post(base + '/v1/me/vehicles', { headers, data: { variantId: car.id, engine: '1.6' } })
    ).status(),
    201,
  );
  await p.goto(base + '/garage');
  await p.locator('[data-file]').setInputFiles('apps/web/public/img/models/Q243543.jpg');
  await p.locator('[data-clear-photo]').waitFor();
  await p.goto(base + '/');
  await p.locator('.road-photo img[src^="data:image/jpeg"]').waitFor();
  await p.locator('.quick a[href="/insurance"]').click();
  await p.locator('[data-company="medgulf"] details summary').click();
  const quote = p.locator('[data-company="medgulf"]');
  await quote.locator('[name="premium"]').fill('55');
  await quote.locator('[data-quote] .btn').click();
  await p.locator('.comparison').waitFor();
  await p.reload();
  await p.locator('.comparison').waitFor();
  assert.match(await p.locator('.comparison').textContent(), /USD 55/);
  for (const stars of [4, 5, 0]) {
    await quote.locator('summary').click();
    await quote.locator('select').selectOption(String(stars));
    const result = p.waitForResponse(r => r.url().endsWith('/v1/me/ratings'));
    await quote.locator('[data-rate] .btn').click();
    const response = await result;
    assert.equal(response.status(), 200);
    assert.equal((await response.json()).data.find(x => x.insurer === 'medgulf')?.mine ?? 0, stars);
    await quote.locator('details:not([open])').waitFor({ state: 'attached' });
  }
  await p.locator('a[href="/insurance?type=m"]').click();
  await p.locator('[aria-current=page][href="/insurance?type=m"]').waitFor();
  assert.equal(await p.locator('.comparison').count(), 0);
  await p.route('**/v1/shop/config', r =>
    new Promise(resolve => setTimeout(resolve, 6000)).then(() => r.abort()).catch(() => {}),
  );
  await p.goto(base + '/roadside', { waitUntil: 'commit' });
  await p.locator('a[href="tel:140"]').waitFor({ timeout: 4500 });
  assert.deepEqual(errors, []);
  console.log('Owner photo, annual quote, rating update/removal, filters and emergency links passed');
} finally {
  await browser.close();
}
