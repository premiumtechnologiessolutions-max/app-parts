// Run on a seeded local test instance. No company is contacted.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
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
  p.setDefaultTimeout(12000);
  p.on('pageerror', e => errors.push(e.message));
  const headers = { 'X-App-Parts': '1' };
  const photo = 'apps/web/public/img/models/Q243543.jpg';
  const fresh = await browser.newPage({
    viewport: { width: 390, height: 844 },
    colorScheme: 'dark',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  fresh.setDefaultTimeout(12000);
  fresh.on('pageerror', e => errors.push(e.message));
  const shots = process.env.SCREENSHOT_DIR;
  const snapshot = async name => {
    if (!shots) return;
    mkdirSync(shots, { recursive: true });
    await fresh.evaluate(() => document.fonts.ready.then(() => true));
    await fresh.screenshot({ path: shots + '/' + name + '.png' });
  };
  const posts = [];
  fresh.on('request', req => {
    if (req.method() === 'POST') posts.push(req.postData() || '');
  });
  await fresh.goto(base + '/');
  await fresh.locator('.primary-car').waitFor();
  await snapshot('01-home');
  await fresh.locator('.primary-car').click();
  await fresh.locator('[data-find]').waitFor();
  await fresh.goto(base + '/garage/add?make=Toyota&model=Corolla&year=2016');
  const picker = fresh.locator('.photo-tools [data-file]');
  const preview = fresh.locator('[data-photo-preview]');
  await picker.setInputFiles(photo);
  await preview.waitFor();
  await snapshot('02-personal-preview');
  const src = await preview.getAttribute('src');
  assert.ok(src.startsWith('data:image/jpeg;base64,'));
  await fresh.locator('[data-clear-photo]').click();
  await preview.waitFor({ state: 'hidden' });
  await picker.setInputFiles(photo);
  await preview.waitFor();
  await fresh.locator('form [type=submit]').click();
  const saved = fresh.locator('.road-photo img.personal');
  await saved.waitFor();
  assert.ok((await saved.getAttribute('src')) === src);
  assert.ok(posts.length > 0 && posts.every(body => !body.includes('base64') && body.length < 4096));
  await fresh.reload();
  await saved.waitFor();
  await snapshot('03-personal-home');
  await fresh.locator('.vehicle-stage .photo-pick').waitFor();
  await fresh.locator('.quick a[href="/insurance"]').click();
  await fresh.locator('.policy-photo').waitFor();
  assert.ok((await fresh.locator('.policy-photo').getAttribute('src')) === src);
  await snapshot('04-insurance');
  await fresh.setViewportSize({ width: 768, height: 1024 });
  await fresh.locator('[data-company=adir] [data-prepare]').click();
  assert.equal(await fresh.locator('[data-recipient]').inputValue(), 'adir');
  assert.match(await fresh.locator('[data-letter]').textContent(), /Toyota Corolla/);
  await snapshot('05-draft');
  await fresh.setViewportSize({ width: 390, height: 844 });
  await fresh.goto(base + '/garage');
  await fresh.locator('.carcard img.personal').waitFor();
  await fresh.locator('.carcard a.btn').click();
  await fresh.locator('.bookhead img.personal').waitFor();
  assert.ok((await fresh.locator('.bookhead img.personal').getAttribute('src')) === src);
  await fresh.goto(base + '/');
  await picker.setInputFiles({ name: 'not-a-photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('bad') });
  await fresh.locator('.photo-tools [role=alert]').waitFor();
  assert.ok((await saved.getAttribute('src')) === src);
  await picker.setInputFiles('apps/web/public/img/models/Q914069.jpg');
  await fresh.locator('.photo-tools [role=alert]').waitFor({ state: 'hidden' });
  await fresh.locator('[data-pick-photo]:enabled').waitFor();
  assert.ok((await saved.getAttribute('src')) !== src);
  await fresh.locator('[data-clear-photo]').click();
  await fresh.locator('dialog button[value=yes]').click();
  await saved.waitFor({ state: 'detached' });
  await fresh.reload();
  await fresh.locator('.road-photo img:not(.personal)').waitFor();
  await fresh.close();
  console.log('Car creation, local preview, personal home and insurance, replacement and removal passed');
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
  await quote.locator('[data-request]').click();
  assert.match(await p.locator('.comparison').textContent(), /ناطر ردّ/);
  await quote.locator('[name=deductible]').fill('٠');
  await quote.locator('[name=limit]').fill('١٠٠٠٠٠٠');
  await quote.locator('[name=exclusions]').fill('Off-road');
  await quote.locator('[name="premium"]').fill('55');
  await quote.locator('[data-quote] .btn').click();
  await p.locator('.comparison').waitFor();
  await p.reload();
  await p.locator('.comparison').waitFor();
  assert.match(await p.locator('.comparison').textContent(), /USD 55/);
  assert.match(await p.locator('.comparison').textContent(), /USD 0.*USD 1000000.*Off-road/s);
  const second = p.locator('[data-company="adir"]');
  await second.locator('summary').click();
  await second.locator('[name=premium]').fill('٥١٫٢٥');
  await second.locator('select').selectOption('3');
  await quote.locator('select').selectOption('4');
  await p.locator('.lang').click();
  await p.locator('html[lang=en] .policy details[open]').first().waitFor();
  assert.equal(await second.locator('[name=premium]').inputValue(), '٥١٫٢٥');
  assert.equal(await quote.locator('[name=premium]').inputValue(), '55');
  assert.equal(await second.locator('select').inputValue(), '3');
  assert.equal(await quote.locator('select').inputValue(), '4');
  await second.locator('[data-quote] .btn').click();
  assert.match(await p.locator('.comparison').textContent(), /USD 51.25.*USD 55/s);
  await second.locator('[name=premium]').fill('-2');
  await second.locator('[data-quote] .btn').click();
  await second.locator('[aria-invalid=true]').waitFor();
  assert.match(await p.locator('.comparison').textContent(), /USD 51.25/);
  await second.locator('[data-clear]').click();
  assert.doesNotMatch(await p.locator('.comparison').textContent(), /USD 51.25/);
  for (const stars of [4, 5, 0]) {
    await quote.locator('select').selectOption(String(stars));
    const result = p.waitForResponse(r => r.url().endsWith('/v1/me/ratings'));
    await quote.locator('[data-rate] .btn').click();
    const response = await result;
    assert.equal(response.status(), 200);
    assert.equal((await response.json()).data.find(x => x.insurer === 'medgulf')?.mine ?? 0, stars);
    await quote.locator('[data-rate] button:enabled').waitFor();
    assert.equal(await quote.locator('details').evaluate(d => d.open), true);
    assert.equal(await quote.locator('select').inputValue(), stars ? String(stars) : '');
    assert.equal(await second.locator('select').inputValue(), '3');
    assert.equal(await quote.locator('[data-rate] button').evaluate(b => document.activeElement === b), true);
  }
  await p.locator('a[href="/insurance?type=m"]').click();
  await p.locator('[aria-current=page][href="/insurance?type=m"]').waitFor();
  assert.equal(await p.locator('.comparison').count(), 0);
  const upper = p.locator('[data-limit="2"]');
  if (await upper.count()) {
    await upper.focus();
    await p.keyboard.press('Enter');
    assert.equal(await upper.getAttribute('aria-pressed'), 'true');
    const changes = await p.locator('[data-difference] bdi').allTextContents();
    const expected = ['USD 20', 'USD 500,000'];
    assert.deepEqual(changes, expected);
    assert.equal(await p.locator('[data-company="medgulf"] [name=premium]').inputValue(), '');
    assert.equal(await p.locator('.comparison').count(), 0);
  }
  await p.goBack();
  await p.locator('.comparison').waitFor();
  assert.equal(await second.locator('[name=premium]').inputValue(), '');
  assert.equal(await quote.locator('[name=premium]').inputValue(), '55');
  await p.route('**/v1/shop/config', r =>
    new Promise(resolve => setTimeout(resolve, 6000)).then(() => r.abort()).catch(() => {}),
  );
  await p.goto(base + '/roadside', { waitUntil: 'commit' });
  await p.locator('a[href="tel:140"]').waitFor({ timeout: 4500 });
  assert.deepEqual(await p.locator('.calls a').evaluateAll(as => as.map(a => a.getAttribute('href'))), [
    'tel:140',
    'tel:125',
    'tel:112',
  ]);
  assert.equal(await p.locator('[data-locate]').count(), 0);
  await p.goto(base + '/lights', { waitUntil: 'commit' });
  await p.locator('main h1').waitFor({ timeout: 4500 });
  assert.deepEqual(errors, []);
  console.log('Owner photo, annual quote, rating update/removal, filters and emergency links passed');
} finally {
  await browser.close();
}
