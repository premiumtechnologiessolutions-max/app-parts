// Dedicated loopback test installation only. Each run uses its own synthetic identities.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { packs } from '../../../packages/domain/src/market.mjs';
import { today, addDays } from '../../../packages/domain/src/car-book.mjs';
import pg from 'pg';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:3000';
for (const url of [base, process.env.DATABASE_URL])
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname));
assert.equal((await (await fetch(base + '/v1/shop/config')).json()).data.demo, true);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const call = async (p, method, path, data) => {
  const r = await p.context().request.fetch(base + path, { method, headers: { 'X-App-Parts': '1' }, data });
  const body = await r.json();
  assert.ok(r.ok(), method + ' ' + path + ' ' + body.error?.code);
  return body.data;
};
const invite = (role, name) =>
  execFileSync(process.execPath, ['scripts/invite-' + role + '.mjs', name, base], {
    encoding: 'utf8',
  }).trim();
const yes = p => p.locator('dialog [value=yes]').click();
const issues = [];
async function journey(lang, width) {
  const label = lang + '-' + width,
    ar = lang === 'ar',
    stamp = randomUUID().slice(0, 8),
    number = 'GLB-' + stamp;
  const open = async () => {
    const c = await browser.newContext({
      viewport: { width, height: width === 390 ? 844 : 900 },
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    await c.addInitScript(value => localStorage.setItem('ap.lang', value), lang);
    const p = await c.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror', e => issues.push(e.name + ' ' + e.message));
    return p;
  };
  const [driver, seller, admin] = await Promise.all([open(), open(), open()]);
  const snap = async (p, name) => {
    await p.evaluate(async () => {
      window.scrollTo(0, 0);
      await document.fonts.ready;
      await Promise.all(
        [...document.images]
          .filter(i => i.getBoundingClientRect().top < innerHeight)
          .map(i => i.decode().catch(() => {})),
      );
    });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, name);
    if (shots) await p.screenshot({ path: shots + '/' + name + '-' + label + '.png' });
  };
  try {
    await driver.goto(base);
    await driver.locator('.country-link').focus();
    await driver.keyboard.press('Enter');
    await driver.locator('.market-page').waitFor();
    for (const pack of packs.slice(1)) {
      await driver.locator('a[href="/markets/' + pack.code + '?lang=' + lang + '"]').click();
      await driver.locator('a[aria-current][href^="/markets/' + pack.code + '"]').waitFor();
      assert.equal(await driver.locator('html').getAttribute('dir'), ar ? 'rtl' : 'ltr');
      assert.equal(await driver.locator('script,form,[href^="tel:"]').count(), 0);
      assert.ok((await driver.locator('body').textContent()).includes(pack.brand));
      if (pack.code === 'JO') {
        await snap(driver, 'countries');
        await driver.evaluate(axe);
        const failed = await driver.evaluate(async () =>
          (
            await globalThis.axe.run(document, {
              runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
            })
          ).violations.map(v => v.id),
        );
        assert.deepEqual(failed, []);
      }
    }
    await driver.locator('a[href="/"]').click();
    await driver.locator('.bay .btn').click();
    for (const name of ar ? ['تويوتا', 'كورولا', '2016'] : ['Toyota', 'Corolla', '2016'])
      await driver.getByRole('link', { name, exact: true }).click();
    await driver.locator('#engine').selectOption('1.6');
    await driver.locator('form .btn').click();
    await driver.locator('.bay .mycar').waitFor();
    const car = (await call(driver, 'GET', '/v1/me')).garage[0];
    await snap(driver, 'garage');
    await seller.goto(invite('supplier', 'Global ' + stamp));
    await seller.locator('.desktabs').waitFor();
    const org = (await call(seller, 'GET', '/v1/me')).suppliers[0].id;
    await call(seller, 'PUT', '/v1/supplier/shops/' + org, { phone: '01 234 567' });
    for (const [condition, price] of [
      ['new', '21.15'],
      ['used', '12.45'],
    ]) {
      const part = { kind: 'brake_pads', maker: 'Global Test', number, description: 'Fixture' };
      await call(seller, 'POST', '/v1/supplier/offers', {
        organizationId: org,
        part,
        condition,
        price,
        stock: '5',
        fits: [car.variantId],
      });
    }
    const part = (await call(driver, 'GET', '/v1/shop/parts?q=' + number)).items[0];
    await admin.goto(invite('admin', 'Test ' + stamp));
    await admin.locator('.waits').waitFor();
    await call(admin, 'POST', '/v1/admin/parts/' + part.id + '/fitment', {
      cars: [car.variantId],
      status: 'verified',
      source: 'Local fixture ' + stamp,
    });
    const source = randomUUID(),
      reference = 'RX-0018-' + stamp;
    await db.query(
      `INSERT INTO catalogue_sources(id,publisher,revision,source_url,reviewed_by,review_due)
      SELECT $1,$3,'1','https://example.test',reviewed_by,now()+interval '1 day'
      FROM fitment_evidence WHERE part_id=$2 AND reviewed_by IS NOT NULL LIMIT 1`,
      [source, part.id, 'DEMO · ' + stamp],
    );
    await db.query("INSERT INTO part_references VALUES($1,$2,$3,'oem')", [part.id, source, reference]);
    await driver.locator('.finder input').fill(reference.replaceAll('-', '').replace('0018', '٠٠١٨'));
    await driver.keyboard.press('Enter');
    await driver.locator('.reference-hit', { hasText: reference }).waitFor();
    await driver.locator('.filters a[href*="fit=reviewed"]').click();
    await driver.locator('.filters [aria-current]').waitFor();
    await driver.locator('.reference-hit', { hasText: reference }).waitFor();
    await snap(driver, 'by-number');
    await driver.locator('.finder input').fill(number);
    await driver.keyboard.press('Enter');
    await driver.locator('.partcard .fit[data-basis=reviewer]').first().click();
    await driver.locator('.fitband[data-basis=reviewer]').waitFor();
    assert.equal(await driver.locator('.segment').count(), 2);
    await driver.locator('.segment').nth(1).click();
    const checkBar = async () => {
      const segment = driver.locator('.segment:has(input:checked)');
      assert.equal(
        await driver.locator('[data-offer-state]').textContent(),
        await segment.locator('span').first().textContent(),
      );
      assert.equal(
        await driver.locator('[data-total]').textContent(),
        await segment.locator('.price').textContent(),
      );
    };
    await checkBar();
    await snap(driver, 'compare');
    const check = driver.locator('.part-check');
    await check.locator('summary').click();
    await check.locator('[data-reference]', { hasText: reference }).waitFor();
    await check.locator('[data-proof]').waitFor();
    const message = check.locator('[data-fit-message]');
    await check.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    assert.equal(await driver.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (shots) await driver.screenshot({ path: shots + '/fit-check-' + label + '.png' });
    const used = await message.inputValue();
    assert.ok(used.includes('2016') && used.includes(number.toUpperCase()) && !used.includes(car.id));
    await driver.locator('.segment').first().click();
    await checkBar();
    assert.notEqual(await message.inputValue(), used);
    await driver.locator('.segment').nth(1).click();
    assert.equal(await message.inputValue(), used);
    await driver.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async text => {
            window.copied = text;
          },
        },
      }),
    );
    await check.locator('[data-fit-copy]').click();
    assert.equal(await driver.evaluate(() => window.copied), used);
    await driver.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }),
    );
    await check.locator('[data-fit-copy]').click();
    assert.equal(
      await message.evaluate(
        el => el.selectionStart === 0 && el.selectionEnd === el.value.length && document.activeElement === el,
      ),
      true,
    );
    await check.locator('summary').click();
    await driver.locator('.buybar button').click();
    await driver.locator('[data-check-match]', { hasText: '1.6' }).waitFor();
    await snap(driver, 'checkout');
    await driver.locator('#fullName').fill(ar ? 'زبون تجريبي' : 'Test Customer');
    await driver.locator('#phone').fill('01 234 567');
    await driver.locator('#governorate').selectOption('bekaa');
    await driver.locator('#address').fill(ar ? 'عنوان تجريبي' : 'Test address');
    await driver.locator('form .btn.wide').click();
    await driver.locator('.trip').waitFor();
    const id = driver.url().split('/').at(-1),
      row = seller.locator('[data-order="' + id + '"]');
    const record = (p = driver, vehicle = car.id) =>
      p.context().request.post(base + '/v1/me/cars/' + vehicle + '/entries', {
        headers: { 'X-App-Parts': '1' },
        data: { orderId: id, topic: 'other', label: 'Fixture', on: today(), cost: '14.95' },
      });
    assert.equal((await record()).status(), 404);
    await seller.goto(base + '/supplier');
    await row.locator('[data-fee] .input').fill('2.50');
    await row.locator('[data-fee] .btn').click();
    await row.locator('details').waitFor();
    // The older decision must outrank a second order awaiting the supplier.
    const fresh = (await call(driver, 'GET', '/v1/shop/parts/' + part.id)).offers.find(
      x => x.condition === 'new',
    );
    const later = await call(driver, 'POST', '/v1/me/orders', {
      requestId: randomUUID(),
      offerId: fresh.id,
      quantity: 1,
      version: fresh.version,
      variantId: car.variantId,
      vehicleId: car.id,
      fullName: 'Test Customer',
      phone: '01 234 567',
      governorate: 'bekaa',
      address: 'Test address',
    });
    assert.deepEqual(
      (await call(driver, 'GET', '/v1/me/orders')).map(o => o.id),
      [id, later.id],
    );
    await driver.goto(base);
    const review = driver.locator('[data-decision] a[href="/orders/' + id + '"]');
    await review.waitFor();
    const summary = await review.textContent();
    assert.match(summary, /1\.6/);
    assert.match(summary, /\$2\.50/);
    assert.match(summary, /\$14\.95/);
    assert.equal(await driver.locator('[data-agree]').count(), 0);
    await snap(driver, 'decision');
    await review.click();
    await driver.locator('[data-agree]').waitFor();
    await snap(driver, 'approval');
    await driver.locator('[data-agree]').click();
    await driver.locator('[data-agree]').waitFor({ state: 'detached' });
    await driver.goto(base);
    await driver.locator('[data-order] a[href="/orders/' + later.id + '"]').waitFor();
    assert.equal(await driver.locator('[data-decision] a').count(), 0);
    await call(driver, 'POST', '/v1/me/orders/' + later.id + '/cancel');
    await seller.reload();
    await row.locator('[data-step=shipped]').click();
    await row.locator('[data-step=delivered]').click();
    await yes(seller);
    await row.waitFor({ state: 'detached' });
    const second = await call(driver, 'POST', '/v1/me/vehicles', {
      variantId: car.variantId,
      nickname: ar ? 'السيارة الثانية' : 'Second car',
      engine: '1.8',
    });
    await driver.goto(base + '/orders/' + id);
    await driver.locator('[data-order-car]', { hasText: '1.6' }).waitFor();
    assert.equal((await record(driver, second.id)).status(), 404);
    assert.equal((await record(seller)).status(), 404);
    const bookPath = '/v1/me/cars/' + car.id;
    const book = () => call(driver, 'GET', bookPath);
    assert.equal((await book()).entries.length, 0);
    // Two tabs race the same installation. Only one record and one cost can survive.
    const attempts = await Promise.all([record(), record()]);
    assert.equal(attempts.filter(r => r.ok()).length, 1);
    const duplicate = attempts.find(r => r.status() === 409);
    assert.equal((await duplicate.json()).error.code, 'INSTALLATION_RECORDED');
    const first = await book();
    assert.equal(first.entries.length, 1);
    assert.equal(first.spent[0].cost, 1495);
    // Removing a mistaken entry allows an explicit correction.
    await call(driver, 'DELETE', bookPath + '/entries/' + first.entries[0].id);
    await driver.reload();
    await driver.locator('[data-book]').waitFor();
    assert.doesNotMatch(await driver.locator('[data-order-car]').textContent(), /1\.8/);
    await snap(driver, 'delivered');
    await driver.locator('[data-book]').click();
    await driver.locator('[data-writing] form').waitFor();
    assert.equal(new URL(driver.url()).pathname, '/garage/' + car.id);
    assert.notEqual(car.id, second.id);
    await driver.locator('[data-install-hint]').waitFor();
    assert.equal(await driver.locator('[data-quick]').isVisible(), false);
    assert.equal(await driver.locator('#cost').inputValue(), '14.95');
    await driver.locator('#cost').fill(ar ? '١٩٫٩٥' : '19.95');
    await snap(driver, 'installation');
    for (const choice of await driver.locator('[data-entry] input[type=radio][value=""]').all())
      await choice.locator('..').click();
    await driver.locator('[data-entry] .btn.wide').click();
    await driver.locator('.booklog .entry').first().waitFor();
    assert.equal((await book()).spent[0].cost, 1995);
    const sale = (await call(seller, 'GET', '/v1/supplier/orders')).find(x => x.id === id);
    assert.ok(sale && !Object.hasOwn(sale, 'installation') && !Object.hasOwn(sale, 'vehicleId'));
    await driver.goto(base + '/orders/' + id);
    const saved = driver.locator('[data-installed]', { hasText: '$19.95' });
    await saved.waitFor();
    assert.equal(await driver.locator('[data-book]').count(), 0);
    const receipt = await call(driver, 'GET', '/v1/me/orders/' + id);
    assert.equal(receipt.dueMinor, '1495');
    assert.equal(receipt.installation.costMinor, '1995');
    if (shots) {
      await saved.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await driver.screenshot({ path: shots + '/saved-' + label + '.png' });
    }
    await driver.locator('[data-case=return]').click();
    await yes(driver);
    await driver.locator('[data-case-state=open]').waitFor();
    const [support] = await call(driver, 'GET', '/v1/me/orders/' + id + '/cases');
    await admin.goto(base + '/admin/orders');
    const issue = admin.locator('[data-support="' + support.id + '"]');
    await issue.locator('[data-decision=review]').click();
    await yes(admin);
    await issue.locator('[data-decision=contact_supplier]').click();
    await yes(admin);
    await issue.waitFor({ state: 'detached' });
    await driver.reload();
    await driver.locator('[data-case-state=closed]').waitFor();
    await driver.goto(base + '/garage/' + car.id + '/expenses');
    await driver.locator('[data-amount]').fill(ar ? '٤٥' : '45');
    await driver.locator('[data-expense] button').click();
    await driver.locator('[data-summary]', { hasText: '64.95' }).waitFor();
    await snap(driver, 'expenses');
    const place = randomUUID(),
      mandate = randomUUID();
    await db.query(
      "INSERT INTO service_places(id,kinds,name,governorate,area,phone,state,checked_at) VALUES($1,ARRAY['oil'],$2,'beirut','Test',$3,'listed',now())",
      [place, 'Service ' + stamp, '+96176' + String(Date.now()).slice(-6)],
    );
    await db.query(
      "INSERT INTO service_mandates(id,place_id,organization_id,listing_checked_at,approved_by,evidence_ref,expires_at) SELECT $1,p.id,$2,p.checked_at,(SELECT actor_id FROM admin_actions WHERE subject_id=$3 LIMIT 1),'fixture',now()+interval '7 days' FROM service_places p WHERE p.id=$4",
      [mandate, org, support.id, place],
    );
    await call(seller, 'POST', '/v1/supplier/places/' + mandate + '/slots', {
      day: addDays(today(), 2),
      hour: 14,
      kind: 'oil',
    });
    await driver.goto(base + '/services?kind=oil');
    const listing = driver.locator('[data-place="' + place + '"]');
    await listing.locator('details summary').click();
    await listing.locator('[data-visit=requested]').click();
    await yes(driver);
    await driver.locator('[data-visit-state=requested]').waitFor();
    await seller.goto(base + '/supplier/shop');
    await seller.locator('[data-visit=accepted]').click();
    await yes(seller);
    await seller.locator('[data-visit-state=accepted]').waitFor();
    await driver.reload();
    await driver.locator('[data-visit-state=accepted]').waitFor();
    await snap(driver, 'service');
    await driver.locator('[data-visit=cancelled]').click();
    await yes(driver);
    await driver.locator('[data-visit-state=cancelled]').waitFor();
    await db.query("UPDATE service_places SET state='hidden' WHERE id=$1", [place]);
    await call(driver, 'DELETE', '/v1/me/vehicles/' + car.id);
    await driver.goto(base + '/orders/' + id);
    await driver.locator('[data-book-unlinked]').waitFor();
    assert.equal((await call(driver, 'GET', '/v1/me/orders/' + id)).installation, null);
    assert.equal(await driver.locator('[data-book]').count(), 0);
    await driver.goto(base + '/roadside');
    await driver.locator('a[href="tel:140"]').waitFor();
    await snap(driver, 'emergency');
    console.log(
      label,
      'country, garage, fit, offers, COD, approval priority, exact car, concurrent installation, correction, archived car, delivery, return review, costs, service, emergency passed',
    );
  } finally {
    await Promise.all([driver, seller, admin].map(p => p.context().close()));
  }
}
try {
  await db.connect();
  for (const width of [390, 1360]) for (const lang of ['ar', 'en']) await journey(lang, width);
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
  await db.end();
}
