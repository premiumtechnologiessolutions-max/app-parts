// Creates a fresh local database and a restricted web role. Never run against live customer records.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { chromium } from 'playwright';
import jpeg from 'jpeg-js';
import { createApplication } from '../../api/src/application.mjs';
import { createSessions } from '../../api/src/session.mjs';
import { loadSite } from '../../api/src/static-site.mjs';
import { grantTables } from '../../../scripts/table-rights.mjs';
import { importCars } from '../../../scripts/import-cars.mjs';

const url = new URL(process.env.DATABASE_URL);
assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
assert.notEqual(process.env.NODE_ENV, 'production');
const token = randomUUID().replaceAll('-', ''),
  role = 'w' + token,
  name = 'ops_' + token;
const cluster = new pg.Client({ connectionString: url.href });
await cluster.connect();
await cluster.query('CREATE DATABASE ' + name);
url.pathname = '/' + name;
const db = new pg.Client({ connectionString: url.href });
let server, browser, web, origin;
const site = await loadSite(fileURLToPath(new URL('../public', import.meta.url)));
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
async function serve() {
  server = createApplication({ client: web, site });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
}
async function stop() {
  if (server?.listening) await new Promise(resolve => server.close(resolve));
}
async function device() {
  const sessions = createSessions(db);
  const cookie = (await sessions.start())['Set-Cookie'].split(';')[0];
  const { accountId: id } = await sessions.resolve(cookie);
  const call = async (path, body, status = 200, method = body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/v1/' + path, {
      method,
      headers: { cookie, 'X-App-Parts': '1', 'X-Market': 'LB', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const result = await response.json();
    assert.equal(response.status, status, path + ' ' + JSON.stringify(result.error));
    return result.data;
  };
  return { id, cookie, call };
}
try {
  await db.connect();
  for (const task of ['scripts/migrate.mjs', 'scripts/seed-demo.mjs'])
    execFileSync(process.execPath, [task], {
      env: { ...process.env, DATABASE_URL: url.href },
      stdio: 'inherit',
    });
  await db.query('CREATE ROLE ' + role + ' NOLOGIN');
  await grantTables(db, 'LB', role);
  web = new pg.Pool({
    connectionString: url.href,
    max: 6,
    onConnect: async c => {
      await c.query('SET ROLE ' + role);
    },
  });
  await serve();
  const [owner, admin, driver, other, supplier] = await Promise.all(Array.from({ length: 5 }, device));
  await db.query(
    "INSERT INTO admins(account_id,name,expires_at) VALUES($1,'Owner',now()+interval '2 days'),($2,'Staff',now()+interval '1 day')",
    [owner.id, admin.id],
  );
  await db.query('SELECT owner_permit($1,true)', [owner.id]);
  const ops = 'admin/operations/',
    my = 'me/requests',
    desk = 'supplier/requests';
  await assert.rejects(web.query('SELECT owner_permit($1,true)', [admin.id]), { code: '42501' });
  for (const d of [admin, other, supplier]) {
    await d.call(ops + 'stock', null, 404);
    await d.call(ops + 'vehicles', {}, 404);
  }
  assert.equal((await fetch(origin + '/v1/' + ops + 'access')).status, 401);
  const sample = await one(
    "SELECT o.id,o.organization_id AS org,o.part_id AS part,p.kind FROM supplier_offers o JOIN parts p ON p.id=o.part_id JOIN inventory i ON i.offer_id=o.id WHERE o.status='active' AND i.on_hand>i.reserved AND p.kind='oil_filter' ORDER BY o.unit_minor LIMIT 1",
  );
  await db.query("INSERT INTO memberships VALUES($1,$2,'supplier')", [supplier.id, sample.org]);
  const family = await driver.call('shop/vehicles/years?make=Mercedes-Benz&model=W123');
  const diesel = family.find(c => c.year === 1978 && c.engine === '616.912');
  assert.equal(diesel.profile.change.month, '1978-08');
  assert.ok(family.some(c => c.year === 1976 && !c.engine));
  const car = (await driver.call('me/vehicles', { variantId: diesel.id }, 201)).id;
  const req = { car, kind: sample.kind, reference: 'AB-1234' };
  await other.call(my, req, 404);
  await other.call(desk, null, 404);
  await driver.call(my, { ...req, reference: '+961 01 123 456' }, 422);
  const requests = await Promise.all([driver.call(my, req), driver.call(my, req)]);
  assert.equal(requests[0].id, requests[1].id);
  const ticket = requests[0].id;
  const queue = (await supplier.call(desk)).items;
  assert.equal(queue.length, 1);
  assert.equal(queue[0].reference, 'AB1234');
  assert.ok(!JSON.stringify(queue).includes(driver.id) && !JSON.stringify(queue).includes(car));
  assert.equal((await owner.call(ops + 'demand'))[0].waiting, 1);
  await admin.call(ops + 'demand', null, 404);
  const reply = queue[0].offers.find(o => o.id === sample.id);
  assert.ok(reply);
  const answer = { offer: reply.id, version: reply.version };
  await other.call(desk + '/' + ticket, answer, 404);
  const foreign = await one(
    'SELECT id,version FROM supplier_offers WHERE organization_id<>$1 AND part_id=$2 LIMIT 1',
    [sample.org, sample.part],
  );
  if (foreign) await supplier.call(desk + '/' + ticket, { offer: foreign.id, version: foreign.version }, 404);
  await supplier.call(desk + '/' + ticket, answer);
  await supplier.call(desk + '/' + ticket, answer, 409);
  assert.equal((await other.call(my)).items.length, 0);
  assert.equal((await driver.call(my)).items[0].replies[0].price, reply.price);
  assert.equal((await owner.call(ops + 'demand'))[0].waiting, 0);
  const numbers = ops + 'numbers/' + sample.part;
  const numberEntry = {
    kind: 'oem',
    reference: 'QA-961-AUTO',
    publisher: 'Test publisher',
    edition: 'Fixture',
    source: 'https://example.org/ref',
    until: '2099-12-31',
  };
  await admin.call(numbers, numberEntry, 404);
  await owner.call(numbers, { ...numberEntry, until: '2005-01-01' }, 422);
  const published = await owner.call(numbers, numberEntry);
  await owner.call(numbers, numberEntry, 409);
  const search = () => driver.call('shop/parts?q=QA961AUTO&variant=' + diesel.id);
  assert.equal((await search()).items[0].id, sample.part);
  assert.notEqual((await search()).items[0].fit, 'verified');
  await owner.call(numbers, { withdraw: published.id });
  assert.equal((await search()).items.length, 0);
  console.log('PASS reviewed reference search and withdrawal, demand queue');
  const stock = await one('SELECT on_hand::int AS qty FROM inventory WHERE offer_id=$1', [sample.id]);
  const edit = {
    id: sample.id,
    stock: stock.qty,
    revision: reply.version,
    newStock: 21,
    price: '27.34',
    reason: 'Test price review',
  };
  await admin.call(ops + 'stock', edit, 404);
  await owner.call(ops + 'stock', { ...edit, price: '0.00' }, 422);
  await owner.call(ops + 'stock', { ...edit, stock: stock.qty + 1 }, 409);
  await owner.call(ops + 'stock', edit);
  await owner.call(ops + 'stock', edit, 409);
  const updated = (await driver.call(my)).items[0].replies[0];
  assert.equal(updated.price, 2734);
  assert.equal(updated.quoted, reply.price);
  assert.ok(updated.changed);
  const selected = await driver.call(
    'shop/parts/' + sample.part + '?variant=' + diesel.id + '&offer=' + sample.id,
  );
  assert.equal(selected.offers.find(o => o.id === sample.id).unitMinor, '2734');
  assert.notEqual(selected.fit, 'verified');
  await other.call(my + '/' + ticket, null, 404, 'DELETE');
  await driver.call(my + '/' + ticket, null, 200, 'DELETE');
  await supplier.call(desk + '/' + ticket, answer, 404);
  assert.equal((await supplier.call(desk)).items.length, 0);
  console.log(
    'PASS role isolation, idempotent search requests, live supplier response, private replies, stale stock, repricing and closure',
  );
  const entry = {
    revision: -1,
    make: 'Test Make',
    model: 'Type A',
    makeAr: 'اختبار',
    modelAr: 'طراز',
    year: 1980,
    engine: 'TEST-42',
    body: 'sedan',
    profile: { generation: 'Series', chassis: 'TEST', trim: 'Fixture', fuel: 'diesel', cc: 2000 },
    source: 'https://example.org/spec',
    listed: true,
  };
  await owner.call(ops + 'vehicles', { ...entry, source: 'javascript:bad' }, 422);
  await owner.call(ops + 'vehicles', { ...entry, photo: 'data:image/jpeg;base64,AAA', credit: 'test' }, 422);
  const data = jpeg.encode({ data: Buffer.alloc(240 * 120 * 4, 220), width: 240, height: 120 }).data;
  const v = await owner.call(ops + 'vehicles', {
    ...entry,
    photo: 'data:image/jpeg;base64,' + data.toString('base64'),
    credit: 'Test fixture',
  });
  await owner.call(ops + 'vehicles', { ...entry, ...v, engine: 'changed' }, 409);
  await owner.call(ops + 'vehicles', entry, 409);
  const getCar = async () => (await driver.call('shop/vehicles/years?make=Test%20Make&model=Type%20A'))[0];
  assert.equal((await getCar()).credit, 'Test fixture');
  const photo = await fetch(origin + '/v1/shop/photo/' + v.id);
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  assert.equal(jpeg.decode(new Uint8Array(await photo.arrayBuffer())).width, 240);
  const term = {
    company: 'adir',
    cover: 'b',
    premium: 120,
    ceiling: 550000,
    reviewed: '2025-01-01',
    until: '2099-12-31',
    active: true,
    source: 'https://example.org/terms',
    revision: -1,
  };
  await owner.call(ops + 'terms', { ...term, company: 'other' }, 422);
  await owner.call(ops + 'terms', { ...term, until: '2026-02-30' }, 422);
  const rate = await owner.call(ops + 'terms', term);
  await owner.call(ops + 'terms', { ...term, ceiling: 450000, until: '2025-01-02' });
  assert.equal((await driver.call('shop/terms')).length, 1);
  await importCars(db);
  await stop();
  await serve();
  assert.equal((await getCar()).profile.chassis, 'TEST');
  assert.equal((await driver.call('shop/terms'))[0].premium, 120);
  assert.equal((await driver.call(my)).items[0].replies[0].price, 2734);
  await assert.rejects(web.query('DELETE FROM admin_actions'), { code: '42501' });
  assert.ok((await one("SELECT count(*)::int AS n FROM admin_actions WHERE action LIKE 'owner_%'")).n >= 5);
  console.log(
    'PASS media, identity lock, active and expired tariffs, catalogue reimport, HTTP server restart, audit protection',
  );
  const times = [];
  for (let batch = 0; batch < 5; batch++)
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        const start = performance.now();
        await driver.call(my);
        times.push(performance.now() - start);
      }),
    );
  console.log('40 local request reads, concurrency 8, p95 ms', Math.round(times.sort((a, b) => a - b)[37]));
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-proxy-server'],
  });
  const errors = [];
  async function screen(d, width, lang) {
    const ctx = await browser.newContext({
      viewport: { width, height: 890 },
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    await ctx.addCookies([{ url: origin, name: 'ap_session', value: d.cookie.split('=')[1] }]);
    await ctx.addInitScript(l => localStorage.setItem('ap.lang', l), lang);
    const p = await ctx.newPage();
    p.setDefaultTimeout(7500);
    p.on('pageerror', e => errors.push(e.message));
    p.on('response', r => {
      if (r.status() >= 500) errors.push(r.status() + ' ' + r.url());
    });
    return p;
  }
  async function snap(p, label) {
    await p.evaluate(() => document.fonts.ready);
    if (shots) await p.screenshot({ path: shots + '/' + label + '.png' });
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      label + ' overflow',
    );
    const report = await p.evaluate(async src => {
      const audit = await new Function(src + ';return axe;')().run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
      });
      return audit.violations.map(v => [v.id, v.impact, v.nodes[0].target]);
    }, axe);
    console.log('WCAG', label, JSON.stringify(report));
    assert.equal(report.filter(([, impact]) => ['critical', 'serious'].includes(impact)).length, 0);
  }
  const a = await screen(owner, 1360, 'en'),
    d = await screen(driver, 390, 'ar'),
    s = await screen(supplier, 360, 'en');
  await a.goto(origin + '/admin');
  await a.locator('[href="/admin/operations"]').click();
  await a.locator('[data-edit="0"]').click();
  await a.locator('[name=reason]').fill('Test completed from the owner console');
  await snap(a, 'operations-en');
  await a.locator('[data-editor] [type=submit]').click();
  await a.locator('[data-editor] form').waitFor({ state: 'detached' });
  await a.goto(origin + '/admin/operations?section=vehicles&q=TEST-42');
  await a.locator('[data-edit="0"]').click();
  await a.locator('[name=makeAr]').fill('تعديل');
  await a.locator('[data-editor] [type=submit]').click();
  await a.locator('[data-editor] form').waitFor({ state: 'detached' });
  assert.equal((await getCar()).makeAr, 'تعديل');
  await a.goto(origin + '/admin/parts/' + sample.part);
  await a.locator('[data-reference-form]').waitFor({ state: 'attached' });
  await a.locator('#pickMake').selectOption('Mercedes-Benz');
  await a.locator('#pickModel').selectOption('W123');
  await a.locator('#pickFrom').selectOption('1978');
  assert.ok(await a.locator('[data-add]').isDisabled());
  await a.locator('#pickType').selectOption({ label: 'W123 · 240 D · 123.123 · 616.912' });
  await a.locator('[data-add]').click();
  const kept = JSON.parse(await a.locator('[name=cars]').inputValue());
  assert.deepEqual(
    kept.filter(v => v.model === 'W123').map(v => v.id),
    [diesel.id],
  );
  await d.goto(origin + '/garage/add?make=Mercedes-Benz&model=W123&year=1978');
  await d.locator('.type-choice').first().waitFor();
  await snap(d, 'types-ar');
  await d.locator('[href*="variant=' + diesel.id + '"]').click();
  await d.locator('[name=nick]').waitFor();
  await snap(d, 'heritage-ar');
  await d.goto(origin + '/insurance?company=adir');
  await d.locator('[data-company=adir] table').waitFor();
  assert.ok(
    (await d.locator('[data-company=adir] table').innerText()).includes((120).toLocaleString('ar-LB')),
  );
  await snap(d, 'term-ar');
  await d.goto(origin + '/requests?kind=oil_filter');
  await d.locator('[name=reference]').fill('AB-456');
  await d.locator('[data-new] button').click();
  await d.getByText('AB456', { exact: true }).waitFor();
  await s.goto(origin + '/supplier/requests');
  await s.locator('[data-answer]').waitFor();
  await s.locator('[name=choice]').selectOption({ index: 1 });
  await snap(s, 'request-supplier-en');
  await s.locator('[data-answer] button').click();
  await s.getByText('Your reply was recorded').waitFor();
  await d.locator('[data-refresh]').click();
  await d.locator('[data-offer]').first().waitFor();
  await snap(d, 'request-ar');
  await d.locator('[data-offer]').first().click();
  await d.waitForURL('**/parts/*?offer=*');
  assert.deepEqual(errors, []);
  console.log(
    'PASS desktop owner stock and vehicle edit, Arabic historical selection and rates, supplier and driver request UI',
  );
  await owner.call(ops + 'terms', { ...term, ...rate, active: false });
  assert.deepEqual(await driver.call('shop/terms'), []);
  await owner.call(ops + 'vehicles', { ...entry, ...v, revision: 2, listed: false, photo: 'remove' });
  assert.equal(await getCar(), undefined);
  await driver.call('me/vehicles', { variantId: v.id }, 422);
  await db.query('UPDATE admins SET granted_at=now() WHERE account_id=$1', [owner.id]);
  await owner.call(ops + 'access', null, 404);
  await db.query('SELECT owner_permit($1,true)', [owner.id]);
  await db.query(
    "UPDATE admins SET granted_at=now()-interval '2 days',expires_at=now()-interval '1 day' WHERE account_id=$1",
    [owner.id],
  );
  await owner.call(ops + 'access', null, 404);
  console.log('PASS withdrawal, hidden vehicles, admin renewal and expiry');
} finally {
  await browser?.close();
  await stop();
  await web?.end();
  await db.end();
  await cluster.query('DROP DATABASE ' + name + ' WITH (FORCE)');
  await cluster.query('DROP ROLE IF EXISTS ' + role);
  await cluster.end();
}
