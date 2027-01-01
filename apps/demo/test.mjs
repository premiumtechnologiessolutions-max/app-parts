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
import { models } from '../../scripts/studio/cars.js';
import { partNames } from '../../scripts/studio/offers.js';

const root = fileURLToPath(new URL('../../', import.meta.url)),
  shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml' },
  script = new Set(['.js', '.mjs']),
  [{ headers }] = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8')).headers;
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost'),
    path = ['/', '/demo', '/insurance'].includes(pathname) ? '/index.html' : pathname;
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
  page.on('requestfailed', r => errors.push(`failed ${r.url()} ${r.failure()?.errorText}`));
  page.on('request', r => {
    const u = new URL(r.url());
    if (['blob:', 'data:'].includes(u.protocol)) return;
    if (
      u.origin !== new URL(base).origin ||
      /^\/(v1\/|health\/|demo-action)/.test(u.pathname) ||
      r.method() !== 'GET'
    )
      errors.push('Unexpected network request: ' + u.pathname);
  });
  const side = name => page.frameLocator(`iframe[name=${name}]`),
    turn = name => page.locator(`[data-side=${name}]`).click(),
    snap = async name => {
      await Promise.all(
        page.frames().map(frame =>
          frame.evaluate(async () => {
            await document.fonts.ready;
            await Promise.all([...document.images].filter(i => i.loading !== 'lazy').map(i => i.decode()));
          }),
        ),
      );
      if (shots) await page.screenshot({ path: `${shots}/${name}.png` });
    };
  await page.goto(new URL('/?view=driver', base).href);
  const driver = side('driver');
  await driver.locator('.bay .btn').waitFor({ timeout: 60000 });
  // The app warms up the roadside modules on idle. Let those finish before
  // navigating the frame away from the driver document.
  await driver
    .locator('main')
    .evaluate(() =>
      Promise.all([import('/js/views/lights.js'), import('/js/service-components.js')]).then(() => true),
    );
  await snap('home');
  await driver.locator('.country-link').click();
  await driver.locator('a[href="/JO-ar.html"]').click();
  await driver.locator('a[aria-current=page][href="/JO-ar.html"]').waitFor();
  await driver.locator('.market-page .btn').click();
  await driver.locator('.bay .btn').waitFor();

  // A car, and the first line in its book. Coming back works though the address bar never moves.
  await driver.locator('.bay .btn').click();
  for (const name of ['تويوتا', 'كورولا', '2016'])
    await driver.getByRole('link', { name, exact: true }).first().click();
  await driver.locator('#nick').waitFor();
  await page.evaluate(() => history.back());
  await driver.getByRole('link', { name: '2016', exact: true }).click();
  await driver
    .locator('.photo-tools input[type=file]')
    .setInputFiles(join(root, 'apps/web/public/img/models/Q243543.jpg'));
  await driver.locator('[data-photo-preview]').waitFor();
  await driver.locator('form .btn.wide').click();
  await driver.locator('.mycar').waitFor();
  await driver.locator('.road-photo .personal[src^="data:image/jpeg;base64,"]').waitFor();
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
  await admin
    .locator('main')
    .evaluate(() =>
      Promise.all([import('/js/views/lights.js'), import('/js/service-components.js')]).then(() => true),
    );
  assert.deepEqual(errors, []);
  // Use the publication window for repeatable price tests, and also test expiry.
  await page.clock.setFixedTime(new Date('2026-12-28T10:00:00Z'));
  const tour = side('tour');
  const ready = async () => {
    await tour.locator('main h1').waitFor({ timeout: 60000 });
    await tour.locator('main[aria-busy]').waitFor({ state: 'detached' });
    assert.equal(await tour.locator('#alert').textContent(), '');
  };
  const step = async selector => {
    await tour.locator(selector).click();
    await ready();
  };
  const action = a => step('[data-action="' + a + '"]');
  const state = async () =>
    page.evaluate(async () => JSON.parse((await window.ask('driver', '/v1/me/orders')).text).data);
  const seen = new Map();
  const checkOverlay = async name => {
    const modal = tour.locator('dialog[open]');
    await modal.waitFor();
    await snap(name);
    assert.deepEqual(
      await modal.evaluate(el => ({
        overflow: el.scrollWidth - el.clientWidth,
        small: [...el.querySelectorAll('button,a,input,textarea,select')]
          .filter(t => !t.hidden && (t.offsetWidth < 44 || t.offsetHeight < 44))
          .map(t => t.textContent),
      })),
      { overflow: 0, small: [] },
    );
  };
  const displayedOffers = () =>
    tour.locator('[data-offer]').evaluateAll(nodes => nodes.map(n => [n.dataset.offer, n.textContent]));
  for (const [width, lang, car, kind] of [
    [390, 'ar', 0, 'brake_pads'],
    [1360, 'en', 1, 'oil_filter'],
    [320, 'en', 2, 'headlamp'],
  ]) {
    const prefix = lang + '-' + width;
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.emulateMedia({ colorScheme: width === 320 ? 'dark' : 'light' });
    const delay = !process.env.BASE_URL && width === 390;
    const gate = Promise.withResolvers();
    if (delay)
      await page.route(
        '**/engine/assets/demo-*.bin',
        async route => {
          await gate.promise;
          await route.continue();
        },
        { times: 1 },
      );
    await page.goto(new URL(lang === 'en' ? '/demo?lang=en' : '/', base).href);
    await ready();
    assert.equal(await tour.locator('html').getAttribute('lang'), lang);
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    await action('cars');
    assert.equal(await tour.locator('[data-pick]').count(), models.length);
    await checkOverlay(prefix + '-vehicles');
    await page.keyboard.press('Escape');
    await tour.locator('dialog').waitFor({ state: 'detached' });
    if (delay) {
      // With the database request held back, exercise every starting offer and photograph.
      for (const [i, model] of models.entries()) {
        await action('cars');
        await step('[data-pick="' + i + '"]');
        const image = tour.locator('.car-photo');
        await image.evaluate(el => el.decode());
        assert.equal(await image.getAttribute('alt'), model.ar);
        for (const item of Object.keys(partNames)) {
          await step('[data-kind="' + item + '"]');
          await action('offers');
          const rows = await displayedOffers();
          assert.ok(rows.length >= 2);
          seen.set(i + '|' + item, rows);
          await action('back');
        }
      }
      assert.equal(seen.size, 36);
      assert.equal(await page.evaluate(() => !!window.demoReady), false);
      await action('cars');
      await step('[data-pick="0"]');
      await step('nav [data-action=insurance]');
      await action('preview');
      assert.match(await tour.locator('.brief').textContent(), /MEDGULF/);
      await step('nav [data-action=parts]');
    }
    await step('[data-car="' + car + '"]');
    await step('[data-kind="' + kind + '"]');
    const photo = tour.locator('img[src*="/img/models/"]').first();
    await photo.evaluate(img => img.decode());
    assert.ok((await photo.getAttribute('src')).endsWith('.jpg'));
    assert.equal(await tour.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth), true);
    await snap(prefix + '-tour');
    await action('offers');
    const firstOffers = await displayedOffers();
    assert.ok(firstOffers.length >= 2);
    await snap(prefix + '-offers');
    if (delay) {
      await tour.locator('[data-action="place"]').click();
      await page.locator('.resume').waitFor();
      await page.locator('.resume').click();
      await ready();
      assert.deepEqual(await displayedOffers(), firstOffers);
    }
    gate.resolve();
    await page.waitForFunction(() => window.demoReady, null, { timeout: 60000 });
    assert.equal((await state())?.length ?? 0, 0);
    if (delay) {
      // Compare public listing text and offer IDs against fresh, live API reads after boot.
      await action('back');
      for (const [i] of models.entries()) {
        await action('cars');
        await step('[data-pick="' + i + '"]');
        for (const item of Object.keys(partNames)) {
          await step('[data-kind="' + item + '"]');
          await action('offers');
          assert.deepEqual(await displayedOffers(), seen.get(i + '|' + item));
          await action('back');
        }
      }
      await action('cars');
      await step('[data-pick="0"]');
      await step('[data-kind="brake_pads"]');
      await action('offers');
      assert.deepEqual(await displayedOffers(), firstOffers);
      console.log('All 36 vehicle and part combinations matched the loaded shop');
      const offer = await tour.locator('[data-offer][aria-pressed=true]').getAttribute('data-offer');
      const setStatus = async status =>
        page.evaluate(
          async ({ offer, status }) => {
            const url = '/v1/supplier/offers/' + offer;
            const { version } = JSON.parse((await window.ask('shop', url)).text).data;
            return (
              await window.ask('shop', url + '/status', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-App-Parts': '1' },
                body: JSON.stringify({ version, status }),
              })
            ).status;
          },
          { offer, status },
        );
      assert.equal(await setStatus('paused'), 200);
      await tour.locator('[data-action=place]').click();
      await tour.locator('#alert').filter({ hasText: 'تغيّر العرض' }).waitFor();
      assert.equal((await state())?.length ?? 0, 0);
      assert.equal(await setStatus('active'), 200);
      await action('offers');
    }
    assert.ok((await tour.locator('[data-offer]').count()) >= 2);
    const region = width === 390 ? 'south' : width === 320 ? 'keserwan_jbeil' : 'bekaa';
    assert.equal(await tour.locator('[name=destination] option').count(), 9);
    await tour.locator('[name=destination]').selectOption(region);
    await step('[data-offer][aria-pressed=true]');
    assert.equal(await tour.locator('[name=destination]').inputValue(), region);
    await action('place');
    assert.match(await tour.locator('[data-stock]').textContent(), /1 (reserved|محجوز)/);
    const [before] = await state();
    assert.equal(before.state, 'processing');
    assert.equal(before.governorate, region);
    await step('[data-fee="5.00"]');
    if (width === 390) {
      await turn('shop');
      await shop.locator('.deskorder').first().waitFor();
      await turn('tour');
      await ready();
      assert.equal(await tour.locator('[data-fee="5.00"]').getAttribute('aria-pressed'), 'true');
    }
    await action('confirm');
    const [confirmed] = await state();
    assert.equal(confirmed.confirmed, true);
    assert.equal(confirmed.agreed, false);
    assert.equal(BigInt(confirmed.dueMinor), BigInt(confirmed.totalMinor) + 500n);
    const stale = await page.evaluate(
      async order =>
        (
          await window.ask('tour', '/demo-action', {
            method: 'POST',
            headers: { 'X-App-Parts': '1' },
            body: JSON.stringify({ id: order.id, version: order.version, step: 'stock' }),
          })
        ).status,
      before,
    );
    assert.equal(stale, 409);
    if (width === 320) await action('declined');
    else {
      await action('agree');
      await action('shipped');
      await action('delivered');
      await snap(prefix + '-receipt');
      await tour.locator('a[href^="/orders/"]').click();
      await driver.locator('.trip').first().waitFor();
      await turn('tour');
      await ready();
    }
    assert.equal((await state())[0].state, width === 320 ? 'cancelled' : 'delivered');
    await step('nav [data-action=insurance]');
    await action('providers');
    await checkOverlay(prefix + '-comparison');
    assert.equal(await tour.locator('[data-choose]').count(), 4);
    assert.equal(await tour.locator('.provider-list a[href^="https://"]').count(), 5);
    await step('[data-choose=adir]');
    assert.equal(await tour.locator('.cost').count(), 0);
    await step('[data-provider=medgulf]');
    await action('cars');
    await step('[data-pick="7"]');
    await action('preview');
    assert.match(await tour.locator('.brief').textContent(), /Honda Civic 2022/);
    await step('nav [data-action=parts]');
    assert.ok((await tour.locator('.vehicle').textContent()).includes(String(models[car].year)));
    await step('nav [data-action=insurance]');
    await action('cars');
    await step('[data-pick="' + car + '"]');
    await step('[data-tier="1"]');
    assert.match(await tour.locator('.delta').textContent(), /250,000/);
    await action('providers');
    assert.match(await tour.locator('.provider-list article').first().textContent(), /750,000/);
    await step('[data-dismiss]');
    await action('preview');
    const brief = await tour.locator('.brief').textContent();
    assert.match(brief, /MEDGULF/);
    assert.match(brief, /750,000/);
    await snap(prefix + '-insurance');
    await action('edit');
    // Driver-entered quotes have separate storage from public examples, scoped to this car and cover.
    await action('quotes');
    const personal = tour.locator('.personal');
    const field = name => personal.locator('[name="' + name + '"]');
    const saveQuote = () => personal.locator('[type=submit]').click();
    assert.equal(await field('premium').inputValue(), '');
    assert.equal(await personal.locator('article').count(), 0);
    await field('premium').fill('1e4');
    await saveQuote();
    assert.equal(await field('premium').getAttribute('aria-invalid'), 'true');
    await field('premium').fill('١٣٤٫٢٥');
    await field('deductible').fill('0');
    await field('limit').fill('٧٥٠٬٠٠٠');
    await field('validUntil').fill('2027-01-08');
    await field('exclusions').fill('TEST · <b>notes</b>');
    await saveQuote();
    const first = personal.locator('[data-personal=medgulf]');
    assert.match(await first.textContent(), /134.25/);
    assert.match(await first.textContent(), /750,000/);
    assert.equal(await first.locator('b').count(), 0);
    assert.match(await first.textContent(), /<b>notes<\/b>/);
    await field('exclusions').fill(lang === 'ar' ? 'بيانات للتجربة' : 'Test data');
    await saveQuote();
    await field('company').selectOption('adir');
    assert.equal(await field('premium').inputValue(), '');
    await field('premium').fill('129.99');
    await field('exclusions').fill(lang === 'ar' ? 'بيانات للتجربة' : 'Test data');
    await field('validUntil').fill('2026-12-27');
    await saveQuote();
    assert.equal(await personal.locator('article').count(), 2);
    assert.match(
      await personal.locator('[data-personal=adir] [data-validity]').textContent(),
      /Expired|انتهى/,
    );
    await checkOverlay(prefix + '-quotes');
    await personal.locator('[data-remove]').click();
    assert.equal(await personal.locator('article').count(), 1);
    await page.keyboard.press('Escape');
    await personal.waitFor({ state: 'detached' });
    await step('[data-cover=b]');
    await action('quotes');
    assert.equal(await personal.locator('article').count(), 0);
    await personal.locator('[data-dismiss]').click();
    await step('[data-cover=m]');
    await step('[data-tier="1"]');
    await action('quotes');
    assert.equal(await field('premium').inputValue(), '134.25');
    await personal.locator('[data-dismiss]').click();
    assert.match(await tour.locator('.cost').textContent(), /65/);
    if (width !== 320)
      await driver
        .locator('main')
        .evaluate(() =>
          Promise.all([import('/js/views/lights.js'), import('/js/service-components.js')]).then(() => true),
        );
    await tour.locator('a.directory').click();
    await driver.locator('[data-company=medgulf] [data-limit="1"][aria-pressed=true]').waitFor();
    assert.match(await driver.locator('[data-summary]').textContent(), /134.25/);
    assert.match(await driver.locator('[data-summary]').textContent(), /2027-01-08/);
    await driver.locator('[data-company=medgulf] [data-prepare]').click();
    assert.match(await driver.locator('[data-letter]').textContent(), /750,000/);
    await turn('tour');
    await ready();
    await step('[data-provider=adir]');
    assert.equal(await tour.locator('.cost').count(), 0);
    await action('lang');
    await driver
      .locator('main')
      .evaluate(() =>
        Promise.all([import('/js/views/lights.js'), import('/js/service-components.js')]).then(() => true),
      );
    assert.notEqual(await page.locator('html').getAttribute('lang'), lang);
    assert.deepEqual(errors, []);
    console.log(prefix + ' · tour, order and insurance passed');
  }
  await page.clock.setFixedTime(new Date('2027-03-27T10:00:00Z'));
  await page.goto(new URL('/insurance', base).href);
  await ready();
  assert.equal(await tour.locator('nav [data-action=insurance]').getAttribute('aria-pressed'), 'true');
  assert.equal(await tour.locator('.cost').count(), 0);
  await action('providers');
  assert.doesNotMatch(await tour.locator('.provider-list').textContent(), /\$|RTF/);
  await step('[data-dismiss]');
  assert.deepEqual(errors, []);
  if (!process.env.BASE_URL) {
    // A corrupted part must not reach the setup parser. Cancel, retry in place, preserve the selection,
    // and verify the pristine cache never contains a previous customer's order.
    const fresh = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const frame = fresh.frameLocator('iframe[name=tour]');
    let key,
      attempts = 0;
    await fresh.route('**/engine/assets/demo-*.bin', async route => {
      key ??= route.request().url();
      if (route.request().url() === key && attempts++ < 3)
        return route.fulfill({ status: 200, body: 'damaged' });
      return route.continue();
    });
    await fresh.goto(new URL('/?view=shop&lang=en', base).href);
    await fresh.locator('.resume').click();
    await frame.locator('[data-car="1"]').click();
    await frame.locator('[data-action=offers]').click();
    await frame.locator('[name=destination]').selectOption('south');
    await frame.locator('[data-action=place]').click();
    await fresh.locator('.retry').waitFor({ timeout: 20000 });
    assert.equal(attempts, 3);
    await fresh.locator('.resume').click();
    assert.equal(await frame.locator('[name=destination]').inputValue(), 'south');
    await frame.locator('[data-action=place]').click();
    await fresh.locator('.retry').click();
    await frame.locator('[data-action=confirm]').waitFor({ timeout: 30000 });
    const orders = () =>
      fresh.evaluate(async () => JSON.parse((await window.ask('driver', '/v1/me/orders')).text).data ?? []);
    const placed = await orders();
    assert.equal(placed.length, 1);
    assert.equal(placed[0].governorate, 'south');
    assert.equal(
      await fresh.evaluate(async () => (await (await caches.open('961-public-seed-v1')).keys()).length),
      1,
    );
    await fresh.reload();
    await fresh.waitForFunction(() => window.demoReady, null, { timeout: 30000 });
    assert.equal((await orders()).length, 0);
    await fresh.close();
    console.log('Damaged download, role fallback, cancellation, retry, single order and clean reload passed');
  }
  console.log(`The demo works at ${process.env.BASE_URL ?? 'dist/demo'}`);
} catch (err) {
  console.error(errors);
  const p = browser.contexts()[0]?.pages()[0];
  if (p && shots) await p.screenshot({ path: shots + '/failure.png' });
  throw err;
} finally {
  await browser.close();
  server.close();
}
