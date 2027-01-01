// Local Chrome, with failures confined to this context. Never place an order or contact a provider.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:3000';
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw Error('Local only');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const c = await browser.newContext({
    serviceWorkers: 'block',
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
  const p = await c.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.setDefaultTimeout(10000);
  // Broken JSON on first boot should produce a usable retry.
  await p.route('**/v1/shop/config', r => r.fulfill({ status: 200, body: 'not JSON' }), { times: 1 });
  await p.goto(base);
  await p.locator('[data-retry]').click();
  await p.locator('.driver').waitFor();
  // First navigation after a dropped script must recover from the browser module cache.
  await p.route('**/js/views/catalogue.js', r => r.abort(), { times: 1 });
  await p.locator('.tabs a[href="/parts"]').click();
  await p.locator('main [role=alert] [data-retry]').waitFor();
  await p.locator('.kinds').first().waitFor();
  assert.equal(await p.evaluate(() => history.state?.moduleRetry), undefined);
  await p.goto(base);
  await p.locator('.driver').waitFor();
  await p.route('**/v1/shop/config', r =>
    r.fulfill({
      json: { data: { demo: true, me: { garage: [], suppliers: [], admin: null, ordering: true } } },
    }),
  );
  let release;
  const stalled = new Promise(done => {
    release = done;
  });
  await p.route('**/v1/me/orders', async r => {
    await stalled;
    await r.abort().catch(() => {});
  });
  await p.reload();
  await p.locator('.driver .finder').waitFor({ timeout: 4000 });
  release();
  await p.locator('[data-order] a[href="/orders"]').waitFor();
  await p.unrouteAll({ behavior: 'wait' });
  await p.route('**/v1/shop/ratings', r => r.fulfill({ json: { data: [{ votes: 'bad' }] } }));
  await p.goto(base + '/insurance');
  await p.locator('[data-company] summary').first().focus();
  await p.keyboard.press('Enter');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.name), 'premium');
  await p.keyboard.type('99');
  await p.keyboard.press('Enter');
  await p.locator('.comparison').waitFor();
  await p.keyboard.press('Tab');
  const checkFocus = async () => {
    await p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const hidden = await p.evaluate(() => {
      const focused = document.activeElement;
      if (focused === document.body || focused.tagName === 'MAIN') return null;
      const el = focused.closest('.segment,.offer,.choices label') ?? focused;
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!el.contains(hit) && !hit?.contains(el))
        return [el.outerHTML.slice(0, 125), hit?.className, innerWidth, innerHeight];
      return null;
    });
    assert.equal(hidden, null, JSON.stringify(hidden));
  };
  await checkFocus();
  // The confirmation dialog must accept Escape and leave the car and trigger intact.
  const headers = { 'X-App-Parts': '1' };
  await c.request.post(base + '/v1/session', { headers });
  const car = (await (await c.request.get(base + '/v1/shop/vehicles/years?make=Toyota&model=Corolla')).json())
    .data[0];
  const added = await c.request.post(base + '/v1/me/vehicles', { headers, data: { variantId: car.id } });
  assert.equal(added.status(), 201);
  await p.goto(base + '/garage');
  await p.locator('[data-remove]').focus();
  await p.keyboard.press('Enter');
  await p.locator('dialog[open] button[value=no]:focus').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('[data-remove]:focus').waitFor();
  await checkFocus();
  const part = (await (await c.request.get(base + '/v1/shop/parts?kind=brake_pads')).json()).data.items.find(
    x => x.offers,
  );
  for (const [width, height] of [
    [320, 620],
    [844, 390],
    [1280, 780],
  ]) {
    await p.setViewportSize({ width, height });
    for (const path of ['/', '/insurance', '/parts/' + part.id]) {
      await p.goto(base + path);
      await p.locator('main h1').first().waitFor();
      await p.locator('main').focus();
      for (let k = 0; k < 13; k++) {
        await p.keyboard.press('Tab');
        await checkFocus();
        if (await p.evaluate(() => document.activeElement === document.body)) break;
      }
    }
  }
  // The database side is covered by test:catalogue. Model a second page in the UI without altering stock.
  const detail = (await (await c.request.get(base + '/v1/shop/parts/' + part.id)).json()).data;
  const first = detail.offers[0],
    condition = first.condition;
  const last = {
    ...first,
    id: '00000000-0000-4000-a000-000000000035',
    supplier: 'Last supplier',
    unitMinor: '8500',
  };
  await p.route('**/v1/shop/parts?*', r => {
    const q = new URL(r.request().url()).searchParams;
    assert.equal(q.get('condition'), condition);
    const page = Number(q.get('page') ?? 1);
    return r.fulfill({
      json: { data: { page, truncated: page === 1, items: [{ ...part, manufacturer: 'Page ' + page }] } },
    });
  });
  await p.route('**/v1/shop/parts/' + part.id + '*', r => {
    const q = new URL(r.request().url()).searchParams;
    const page = q.get('page') === '2' || q.get('offer') === last.id ? 2 : 1;
    return r.fulfill({
      json: {
        data: {
          ...detail,
          offers: [page === 2 ? last : first],
          groups: {
            [condition]: { condition, page, truncated: page === 1, offers: 51, fromMinor: first.unitMinor },
          },
        },
      },
    });
  });
  await p.goto(base + '/parts?kind=brake_pads&condition=' + condition);
  await p.locator('.pager a[rel=next]').click();
  await p.locator('.partcard h3', { hasText: 'Page 2' }).click();
  await p.locator('.pager a[rel=next]').click();
  await p.locator('.offer input:focus').waitFor();
  assert.equal(await p.locator('.offer strong').textContent(), last.supplier);
  await p.locator('.buybar button').click();
  await p.locator('.checkout').waitFor();
  assert.match(await p.locator('.brief').textContent(), /Last supplier/);
  assert.equal(new URL(p.url()).pathname, '/order/' + last.id);
  await p.unrouteAll({ behavior: 'wait' });
  // A delayed catalogue response must not replace the emergency route.
  let finish;
  const gate = new Promise(done => {
    finish = done;
  });
  await p.route('**/v1/shop/stock*', async r => {
    await gate;
    await r.abort().catch(() => {});
  });
  await p.goto(base + '/parts');
  await p.locator('main[aria-busy=true]').waitFor();
  await p.locator('.stuck').click();
  await p.locator('a[href="tel:140"]').waitFor();
  finish();
  await p.unrouteAll({ behavior: 'wait' });
  await p.locator('a[href="tel:140"]').waitFor();
  assert.equal(await p.locator('main').getAttribute('aria-busy'), null);
  assert.deepEqual(errors, []);
  console.log(
    'Retry, delayed orders, invalid ratings, keyboard, dialog, pagination, direct checkout and navigation race passed',
  );
} finally {
  await browser.close();
}
