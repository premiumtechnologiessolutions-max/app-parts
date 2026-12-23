// Drives the admin's side in a real browser against a real database: a link that works once, a shop added and let in,
// its part confirmed until a driver sees it in green, a part hidden, an order that stands still, a word nobody found,
// a lost phone, and the record of it all. Needs the same as e2e.mjs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import pg from 'pg';
import { chromium } from 'playwright';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:3000',
  shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }),
  errors = [];
const open = async (o = {}) => {
  const c = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: 'block',
      permissions: ['clipboard-read', 'clipboard-write'],
      ...o,
    }),
    p = await c.newPage();
  p.setDefaultTimeout(10000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => /Content Security Policy/.test(m.text()) && errors.push(m.text()));
  return p;
};
const snap = async (p, name) => {
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(over <= 0, `${name} overflows by ${over}px`);
  if (shots) await p.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
};
const toast = (p, words) => p.locator('.toast', { hasText: words }).waitFor();
const yes = p => p.locator('dialog [value=yes]').click();
const call = async (p, method, path, data) => {
  const r = await p.context().request.fetch(base + path, { method, headers: { 'X-App-Parts': '1' }, data });
  assert.ok(r.ok(), `${method} ${path}: ${r.status()} ${await r.text()}`);
  return (await r.json()).data;
};
const stamp = String(Date.now()).slice(-6),
  shopName = `محل تجربة ${stamp}`,
  number = `ADM-${stamp}`,
  word = `zzturbo${stamp}`,
  customer = { fullName: `زبون سرّي ${stamp}`, phone: '70' + stamp, address: `شارع سرّي ${stamp}` };
try {
  const link = execFileSync(process.execPath, ['scripts/invite-admin.mjs', 'جورج', base], {
    encoding: 'utf8',
  }).trim();
  const boss = await open(),
    stranger = await open();
  await stranger.goto(base + '/admin');
  await stranger.locator('.empty h2').waitFor();
  assert.equal(await stranger.locator('.tabs a[href="/admin"]').count(), 0);
  await boss.goto(link);
  await boss.locator('.waits').waitFor();
  assert.ok(!boss.url().includes('#'), 'the token stays out of the address');
  await snap(boss, 'home');
  await stranger.goto('about:blank');
  await stranger.goto(link);
  await stranger.locator('.notice.bad').waitFor(); // used once already
  assert.equal(await stranger.locator('.waits').count(), 0);

  // A shop: added, let in with a link, and it lists a part for one car.
  await boss.goto(base + '/admin/suppliers/add');
  await boss.locator('form .btn').click();
  await boss.locator('#shopName-e:not([hidden])').waitFor();
  await boss.locator('#shopName').fill(shopName);
  await boss.locator('#phone').fill('01 234 567');
  await boss.locator('form .btn').click();
  await boss.locator('[data-make]').click();
  await boss.locator('[data-copy]').click();
  await toast(boss, 'انتسخ');
  const shopPage = boss.url(),
    shopLink = await boss.locator('#link').inputValue();
  assert.equal(await boss.evaluate(() => navigator.clipboard.readText()), shopLink);
  await snap(boss, 'supplier');
  const seller = await open();
  await seller.goto(shopLink);
  await seller.locator('.desktabs').waitFor();
  const { suppliers } = await call(seller, 'GET', '/v1/me'),
    years = await call(seller, 'GET', '/v1/shop/vehicles/years?make=Toyota&model=Corolla'),
    car = years.find(y => y.year === 2016),
    other = years.find(y => y.year === 2017);
  const offer = await call(seller, 'POST', '/v1/supplier/offers', {
    organizationId: suppliers[0].id,
    part: { kind: 'brake_pads', maker: 'Admin test', number, description: 'طقم أمامي' },
    condition: 'new',
    price: '20',
    stock: '5',
    fits: [car.id, other.id],
  });

  // The driver of that car sees the supplier's word, and orders.
  const driver = await open();
  await call(driver, 'POST', '/v1/session');
  await call(driver, 'POST', '/v1/me/vehicles', { variantId: car.id });
  const [found] = (await call(driver, 'GET', `/v1/shop/parts?q=${number}`)).items;
  await driver.goto(`${base}/parts/${found.id}`);
  await driver.locator('.fitband.claimed').waitFor();
  const order = await call(driver, 'POST', '/v1/me/orders', {
    requestId: crypto.randomUUID(),
    offerId: offer.id,
    quantity: 2,
    version: 1,
    variantId: car.id,
    governorate: 'bekaa',
    ...customer,
  });

  // Somebody is waiting for this one, so it leads the list. It is confirmed for one car and ruled out for the other.
  await boss.goto(base + '/admin/parts');
  await boss.locator('.partrow', { hasText: number }).click();
  await boss.locator('[data-review]').waitFor();
  assert.equal(await boss.locator('.said li').count(), 1); // one model, two years
  await boss.locator('.verdicts [value=verified]').click();
  await boss.locator('#source-e:not([hidden])').waitFor(); // never without a source
  await boss.locator('.said [data-drop]').click();
  await boss.locator('#source').fill('كاتالوغ تجربة ص 1');
  await boss.locator('.verdicts [value=verified]').click();
  await toast(boss, 'اختار سيارة');
  const pick = async year => {
    await boss.locator('#pickMake').selectOption('Toyota');
    await boss.locator('#pickModel').selectOption('Corolla');
    await boss.locator('#pickFrom').selectOption(year);
    await boss.locator('[data-add]').click();
  };
  await pick('2016');
  await boss.locator('.verdicts [value=verified]').click();
  assert.match(await boss.locator('#ask').textContent(), /2016/);
  await yes(boss);
  await boss.locator('.told .fit.verified').waitFor();
  await snap(boss, 'part');
  await boss.locator('.said li', { hasText: '2017' }).waitFor(); // what is left to decide
  assert.equal(await boss.locator('#source').inputValue(), 'كاتالوغ تجربة ص 1');
  await boss.locator('.verdicts [value=incompatible]').click();
  await yes(boss);
  await boss.waitForURL(base + '/admin/parts'); // nothing left here, so on to the next
  await driver.reload();
  await driver.locator('.fitband.verified').waitFor();

  // A changed mind: the review is taken back and the driver sees the supplier's word again.
  await boss.goto(`${base}/admin/parts/${found.id}`);
  await boss.locator('.told li', { hasText: '2016' }).locator('[data-retract]').click();
  await yes(boss);
  await toast(boss, 'انشالت');
  await driver.reload();
  await driver.locator('.fitband.claimed').waitFor();

  // Its name is corrected, then the part is hidden. The supplier cannot bring it back until we do.
  await boss.locator('#description').fill('طقم خلفي');
  await boss.locator('[data-details] .btn').click();
  await toast(boss, 'مراجعة');
  await boss.locator('[data-hide]').click();
  await yes(boss);
  await toast(boss, 'تخبّت');
  await driver.reload();
  await driver.locator('.empty h2').waitFor();
  await seller.goto(`${base}/supplier/parts/${offer.id}`);
  assert.match(await seller.locator('.brief').textContent(), /طقم خلفي/);
  await seller.locator('[data-status=active]').click();
  await toast(seller, 'لنراجعها');
  await boss.goto(`${base}/admin/parts?show=hidden`);
  await boss.locator('.partrow', { hasText: number }).click();
  await boss.locator('[data-hide]').click();
  await toast(boss, 'رجعت');

  // The order has stood still since this morning. We see the shop to call and never who the order is for.
  await db.query("UPDATE cod_order_events SET created_at=now()-interval '9 hours' WHERE order_id=$1", [
    order.id,
  ]);
  await driver.goto(base + '/orders/' + order.id);
  await driver.locator('[data-late] [data-cancel]').waitFor();
  assert.equal(await driver.locator('[data-cancel]').count(), 1);
  const overview = await call(boss, 'GET', '/v1/admin');
  assert.ok(overview.week.unanswered >= 1);
  await boss.goto(base + '/admin/orders');
  const row = boss.locator(`[data-order="${order.id}"]`);
  await row.waitFor();
  assert.match(await row.textContent(), /ما جاوب.*9 ساعات/s);
  await snap(boss, 'orders');
  const seen = [await boss.content()];
  for (const path of ['', '/orders', '/orders?show=open', '/log', `/parts/${found.id}`, '/suppliers'])
    seen.push(JSON.stringify(await call(boss, 'GET', '/v1/admin' + path)));
  for (const secret of [customer.fullName, customer.address, '+961' + customer.phone, 'bekaa'])
    for (const text of seen) assert.ok(!text.includes(secret), `the admin can see ${secret}`);
  await row.locator('[data-close]').click();
  await yes(boss);
  await toast(boss, 'وقف الطلب');
  await driver.goto(`${base}/orders/${order.id}`);
  assert.equal(await driver.locator('h1').textContent(), 'وقّفنا الطلب');
  await seller.goto(base + '/supplier');
  await seller.locator('details summary').click();
  await seller.locator('.partrow', { hasText: 'وقّفنا الطلب' }).first().waitFor();

  // A word nobody taught us.
  await driver.goto(`${base}/parts?q=${word}`);
  await driver.locator('.empty h2').waitFor();
  await boss.goto(base + '/admin/searches');
  await boss.locator(`[data-term="${word}"] [data-handled]`).click();
  await boss.locator(`[data-term="${word}"]`).waitFor({ state: 'detached' });

  // The shop lost its phone. Then it is suspended and comes back.
  await boss.goto(shopPage);
  await boss.locator('[data-drop]').click();
  await yes(boss);
  await toast(boss, 'طلع الجهاز');
  await seller.goto(base + '/supplier');
  await seller.locator('#code').waitFor();
  await boss.locator('[data-status]').click();
  await yes(boss);
  await toast(boss, 'وقف المورّد');
  assert.equal(await boss.locator('[data-make]').count(), 0);
  await boss.locator('[data-status]').click();
  await toast(boss, 'رجع المورّد');

  // It is all in the record. Then this device gives its access up.
  await boss.goto(base + '/admin/log');
  await boss.locator('[data-revoke]').first().waitFor();
  const record = await boss.locator('main').textContent();
  for (const said of ['بتركب على سيارة', 'ما بتركب', 'شال المراجعة', number, 'خبّى', 'رجّع', shopName, word])
    assert.ok(record.includes(said), said);
  await snap(boss, 'log');
  await boss.locator('[data-mine]').click();
  await yes(boss);
  await boss.locator('.empty h2').waitFor();
  assert.equal((await boss.context().request.get(base + '/v1/admin')).status(), 404);
  assert.deepEqual(errors, []);
  console.log('Admin journey passed');
} finally {
  await browser.close();
  await db.end();
}
