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
import { createStaffAccess } from '../../api/src/staff-access.mjs';
import { enrollStaff } from '../../../scripts/staff.mjs';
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
async function serve(demo = false, staff = null) {
  server = createApplication({ client: web, site, demo, staff });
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
    "SELECT o.id,o.organization_id AS org,o.part_id AS part,p.kind,p.part_number AS number, o.version FROM supplier_offers o JOIN parts p ON p.id=o.part_id JOIN inventory i ON i.offer_id=o.id WHERE o.status='active' AND i.on_hand>i.reserved AND p.kind='oil_filter' AND p.numbered ORDER BY o.unit_minor LIMIT 1",
  );
  await db.query("INSERT INTO memberships VALUES($1,$2,'supplier')", [supplier.id, sample.org]);
  // Put two real connections on the last free space, including a phone upsert at the cap.
  const limitUser = await device();
  const variant = (await one('SELECT id FROM vehicle_variants WHERE listed LIMIT 1')).id;
  for (const garage of [true, false]) {
    const sql = garage
      ? 'INSERT INTO vehicles(id,owner_id,variant_id) SELECT gen_random_uuid(),$1,$2 FROM generate_series(1,$3)'
      : "INSERT INTO my_contacts(owner_id,kind,name,phone) SELECT $1,'oil','Test','+96176'||(100000+n+$2::int) FROM generate_series(1,$3) n";
    await db.query(sql, [limitUser.id, garage ? variant : 0, 19]);
    const first = await web.connect();
    try {
      await first.query('BEGIN');
      await first.query(sql, [limitUser.id, garage ? variant : 100, 1]);
      const insert = garage
        ? limitUser.call('me/vehicles', { variantId: variant }, 409)
        : limitUser.call('me/people', { kind: 'oil', personName: 'QA fixture', phone: '76 250 202' }, 409);
      const blocker = (await first.query('SELECT pg_backend_pid() AS id')).rows[0].id;
      const deadline = Date.now() + 5000;
      let waiting = false;
      while (!waiting && Date.now() < deadline) {
        waiting = (
          await one(
            'SELECT EXISTS(SELECT FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))) AS yes',
            [blocker],
          )
        ).yes;
        if (!waiting) await new Promise(resolve => setTimeout(resolve, 20));
      }
      await first.query('COMMIT');
      await insert;
      assert.ok(waiting, 'competing HTTP insert waited for the owner lock');
    } finally {
      await first.query('ROLLBACK');
      first.release();
    }
    const rows = await one(
      'SELECT count(*)::int AS n FROM ' + (garage ? 'vehicles' : 'my_contacts') + ' WHERE owner_id=$1',
      [limitUser.id],
    );
    assert.equal(rows.n, 20);
  }
  await limitUser.call('me/people', { kind: 'oil', personName: 'Renamed Test', phone: '76 100 001' }, 201);
  assert.equal((await limitUser.call('me/people')).filter(p => p.name === 'Renamed Test').length, 1);
  console.log('PASS concurrent last garage and contact slots and rename at cap');
  const family = await driver.call('shop/vehicles/years?make=Mercedes-Benz&model=W123');
  const diesel = family.find(c => c.year === 1978 && c.engine === '616.912');
  assert.equal(diesel.profile.change.month, '1978-08');
  assert.ok(family.some(c => c.year === 1976 && !c.engine));
  const car = (await driver.call('me/vehicles', { variantId: diesel.id }, 201)).id;
  const req = { car, kind: sample.kind, reference: sample.number };
  const normalized = sample.number.replaceAll('-', '');
  const offerPath = 'supplier/offers/' + sample.id;
  const initial = await supplier.call(offerPath);
  const fitEdit = {
    price: String(Number(initial.unitMinor) / 100),
    stock: String(initial.onHand),
    seen: initial.onHand,
    version: initial.version,
    fits: [diesel.id],
    fitRevision: initial.fitRevision,
  };
  await supplier.call(offerPath, fitEdit, 200, 'PUT');
  await supplier.call(offerPath, { ...fitEdit, fits: [] }, 409, 'PUT');
  const saved = await supplier.call(offerPath);
  assert.deepEqual(saved.fitRevision, [diesel.id]);
  assert.equal(saved.version, initial.version);
  await supplier.call(
    offerPath,
    { ...fitEdit, fitRevision: saved.fitRevision, fits: initial.fitRevision },
    200,
    'PUT',
  );
  console.log('PASS stale fitment-only save rejected and prices unchanged');
  const wrong = await driver.call(my, { ...req, reference: 'QA-961-AUTO' });
  assert.deepEqual((await supplier.call(desk)).items[0].offers, []);
  await supplier.call(desk + '/' + wrong.id, { offer: sample.id, version: sample.version }, 404);
  await driver.call(my + '/' + wrong.id, null, 200, 'DELETE');
  await other.call(my, req, 404);
  await other.call(desk, null, 404);
  await driver.call(my, { ...req, reference: '+961 01 123 456' }, 422);
  const requests = await Promise.all([driver.call(my, req), driver.call(my, req)]);
  assert.equal(requests[0].id, requests[1].id);
  const ticket = requests[0].id;
  const queue = (await supplier.call(desk)).items;
  assert.equal(queue.length, 1);
  assert.equal(queue[0].reference, normalized);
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
  const via = await driver.call(my, { ...req, reference: 'qa 961 auto' });
  assert.ok(
    (await supplier.call(desk)).items.find(x => x.id === via.id).offers.some(x => x.id === sample.id),
  );
  await supplier.call(desk + '/' + via.id, answer);
  assert.equal((await owner.call(ops + 'demand'))[0].waiting, 0);
  await owner.call(numbers, { withdraw: published.id });
  assert.equal((await driver.call(my)).items.find(x => x.id === via.id).replies[0].price, null);
  assert.equal((await owner.call(ops + 'demand'))[0].waiting, 1);
  await driver.call(my + '/' + via.id, null, 200, 'DELETE');
  console.log(
    'PASS unrelated number denied, reviewed alias eligible, withdrawn match no longer answers demand',
  );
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
  const company = {
    name: 'Example Test Insurance',
    nameAr: 'تجربة تأمين',
    covers: 'bm',
    active: true,
    until: '2099-12-31',
    source: 'https://example.org/plans',
    revision: -1,
  };
  await admin.call(ops + 'companies', company, 404);
  await owner.call(ops + 'companies', { ...company, covers: 'bb' }, 422);
  await owner.call(ops + 'companies', { ...company, source: 'http://example.org' }, 422);
  await owner.call(ops + 'companies', { ...company, until: '2000-04-01' }, 422);
  await owner.call(
    ops + 'companies',
    { ...company, photo: 'data:image/jpeg;base64,AAA', credit: 'Test' },
    422,
  );
  const created = await owner.call(ops + 'companies', {
    ...company,
    photo: 'data:image/jpeg;base64,' + data.toString('base64'),
    credit: 'QA image',
  });
  const markURL = origin + '/v1/shop/insurer-mark/' + created.id;
  assert.equal((await fetch(markURL)).headers.get('content-type'), 'image/jpeg');
  assert.equal(
    (await one("SELECT count(*)::int AS n FROM admin_actions WHERE detail::text LIKE '%data:image/%'")).n,
    0,
  );
  await owner.call(ops + 'companies', company, 409);
  const directory = () => driver.call('shop/insurers');
  const listed = (await directory()).find(p => p.name === company.name);
  assert.equal(listed.mark, created.id);
  assert.equal(listed.credit, 'QA image');
  assert.match(listed.code, /^lb_[a-f0-9]{32}$/);
  const score = { insurer: listed.code, stars: 4 };
  assert.equal((await driver.call('me/ratings', score)).find(r => r.insurer === listed.code).mine, 4);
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
  await owner.call(ops + 'terms', { ...term, company: listed.code, cover: 'a' }, 422);
  const customRate = { ...term, company: listed.code };
  const written = await owner.call(ops + 'terms', customRate);
  assert.equal((await driver.call('shop/terms'))[0].company, listed.code);
  const reduced = { ...company, ...created, covers: 'm' };
  const changed = await owner.call(ops + 'companies', reduced);
  await owner.call(ops + 'companies', reduced, 409);
  await owner.call(ops + 'companies', { ...company, ...changed, name: 'Unrelated provider' }, 409);
  assert.deepEqual(await driver.call('shop/terms'), []);
  await owner.call(ops + 'terms', { ...customRate, ...written }, 422);
  const restored = await owner.call(ops + 'companies', { ...company, ...changed });
  assert.deepEqual(await driver.call('shop/terms'), []);
  await owner.call(ops + 'terms', { ...customRate, ...written }, 409);
  await owner.call(ops + 'companies', { ...company, ...restored, active: false });
  assert.equal((await fetch(markURL)).status, 404);
  assert.ok(!(await directory()).some(p => p.code === listed.code));
  await driver.call('me/ratings', score, 422);
  assert.ok(!(await driver.call('shop/ratings')).some(r => r.insurer === listed.code));
  console.log(
    'PASS insurer lifecycle, immutable rating identity, coverage withdrawal, no price resurrection',
  );
  const rate = await owner.call(ops + 'terms', term);
  await owner.call(ops + 'terms', { ...term, ceiling: 450000, until: '2025-01-02' });
  assert.equal((await driver.call('shop/terms')).length, 1);
  await importCars(db);
  await stop();
  await serve();
  assert.equal((await getCar()).profile.chassis, 'TEST');
  assert.equal((await driver.call('shop/terms'))[0].premium, 120);
  assert.equal((await driver.call(my)).items.find(x => x.id === ticket).replies[0].price, 2734);
  await assert.rejects(web.query('DELETE FROM admin_actions'), { code: '42501' });
  assert.ok((await one("SELECT count(*)::int AS n FROM admin_actions WHERE action LIKE 'owner_%'")).n >= 5);
  console.log(
    'PASS media, identity lock, active and expired tariffs, catalogue reimport, HTTP server restart, audit protection',
  );
  await db.query("UPDATE organizations SET phone='+96176001016' WHERE id=$1", [sample.org]);
  const sale = await driver.call(
    'me/orders',
    {
      requestId: randomUUID(),
      offerId: sample.id,
      quantity: 2,
      version: selected.offers.find(o => o.id === sample.id).version,
      variantId: diesel.id,
      vehicleId: car,
      fullName: 'Test Customer',
      phone: '01 234 567',
      governorate: 'bekaa',
      address: 'Test address',
    },
    201,
  );
  const buyerPath = 'me/orders/' + sale.id,
    sellerPath = 'supplier/orders/' + sale.id;
  const version = async () => (await driver.call(buyerPath)).version;
  const report = ops + 'cash',
    ledger = report + '/' + sale.id;
  const receipt = { revision: 0, amount: '٤٠٫٠٠', kind: 'receipt', proof: 'COD-QA-01' };
  await owner.call(ledger, receipt, 404);
  await supplier.call(sellerPath + '/confirm', { version: await version(), delivery: '3.25' });
  await driver.call(buyerPath + '/agree', { version: await version() });
  for (const step of ['shipped', 'delivered'])
    await supplier.call(sellerPath + '/advance', { version: await version(), step });
  for (const person of [admin, supplier, driver]) {
    await person.call(report, null, 404);
    await person.call(ledger, receipt, 404);
  }
  assert.equal((await driver.call(buyerPath)).dueMinor, '5793');
  const due = await owner.call(report);
  assert.deepEqual(due.sums, {
    expected: '5793',
    received: '0',
    outstanding: '5793',
    refunded: '0',
    net: '0',
  });
  assert.equal(due.items[0].id, sale.id);
  assert.equal((await owner.call(report + '?from=2001-01-01&to=2001-01-01')).total, 0);
  await owner.call(report + '?from=2026-02-29&to=2026-03-01', null, 422);
  assert.ok(!/Test Customer|Test address|234 567/.test(JSON.stringify(await owner.call(ledger))));
  await owner.call(ledger, { ...receipt, amount: '57.94' }, 422);
  await owner.call(ledger, { ...receipt, amount: '0' }, 422);
  await owner.call(ledger, { ...receipt, proof: 'name@example.org' }, 422);
  // Two open tabs submit the same revision together. Exactly one transaction may post.
  const results = await Promise.all(
    [1, 2].map(() =>
      fetch(origin + '/v1/' + ledger, {
        method: 'POST',
        headers: {
          cookie: owner.cookie,
          'X-App-Parts': '1',
          'X-Market': 'LB',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(receipt),
      }).then(r => r.status),
    ),
  );
  assert.deepEqual(results.sort(), [200, 409]);
  assert.equal((await owner.call(ledger)).revision, 1);
  await owner.call(ledger, receipt, 409);
  await owner.call(ledger, { ...receipt, revision: 1, amount: '1', proof: 'cod-qa-01' }, 409);
  const refund = { revision: 1, amount: '3.50', kind: 'refund', proof: 'RET-QA-01' };
  await owner.call(ledger, refund, 422);
  const issue = await driver.call(buyerPath + '/cases', { kind: 'return' });
  const decision = 'admin/cases/' + issue.id;
  await admin.call(decision, { action: 'review' });
  await owner.call(ledger, refund, 422);
  await admin.call(decision, { action: 'resolved' });
  await db.query('SELECT owner_permit($1,true)', [admin.id]);
  await admin.call(ledger, refund, 422);
  await db.query('SELECT owner_permit($1,false)', [admin.id]);
  await owner.call(ledger, { ...refund, amount: '40.01' }, 422);
  await owner.call(ledger, refund);
  await owner.call(ledger, { ...receipt, revision: 2, reverses: 1, proof: 'FIX-1' }, 422);
  await owner.call(ledger, { ...refund, revision: 2, reverses: 2, proof: 'FIX-2' });
  await owner.call(ledger, { ...refund, revision: 3, reverses: 2, proof: 'FIX-3' }, 422);
  await owner.call(ledger, { ...refund, revision: 3, amount: '4.50', proof: 'RET-QA-02' });
  await owner.call(ledger, { ...refund, revision: 4, reverses: 2, proof: 'FIX-4' }, 409);
  await assert.rejects(web.query('DELETE FROM cod_receipts'), { code: '42501' });
  await stop();
  await serve();
  assert.deepEqual((await owner.call(report + '?q=' + sale.id.slice(0, 8))).sums, {
    expected: '5793',
    received: '4000',
    outstanding: '1793',
    refunded: '450',
    net: '3550',
  });
  console.log(
    'PASS delivery fee, independent returns, correction trail, receipt limits, access and totals after restart',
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
  await a.locator('[href="/admin/finance"]').click();
  await a.locator('[data-cash]').waitFor();
  await snap(a, 'finance-en');
  await a.locator('[data-cash]').click();
  await a.locator('[data-ledger] [name=amount]').fill('17.93');
  await a.locator('[data-ledger] [name=proof]').fill('COD-QA-02');
  await a.locator('[data-ledger] button').click();
  await a.locator('dialog [value=yes]').click();
  await a.locator('[data-revision="5"]').waitFor();
  assert.equal((await owner.call(report + '?open=1')).total, 0);
  assert.equal((await owner.call(report)).sums.net, '5343');
  await a.goto(origin + '/admin/finance');
  await a.locator('[data-cash]').waitFor();
  await a.locator('details summary').first().click();
  await a.locator('[data-filter] [name=open]').check();
  await a.locator('[data-filter] button').click();
  await a.getByText('No deliveries on this page.', { exact: false }).waitFor();
  const ar = await screen(owner, 320, 'ar');
  await ar.goto(origin + '/admin/finance?id=' + sale.id);
  await ar.locator('[data-revision="5"]').waitFor();
  await snap(ar, 'receipt-ar');
  const proof = ar.locator('[data-revision="5"] [data-proof]');
  assert.equal(await proof.innerText(), 'COD-QA-02');
  assert.ok(
    await proof.evaluate(el => {
      const box = el.getBoundingClientRect(),
        row = el.closest('article');
      return (
        el.getClientRects().length === 1 &&
        getComputedStyle(el).direction === 'ltr' &&
        box.top >= row.querySelector('strong').getBoundingClientRect().bottom &&
        box.bottom <= row.querySelector('time').getBoundingClientRect().top
      );
    }),
  );
  await focusShot('[data-revision="3"]', 'ledger-ar');
  await ar.setViewportSize({ width: 390, height: 890 });
  async function focusShot(selector, label) {
    await ar.locator(selector).first().waitFor();
    await ar
      .locator(selector)
      .first()
      .evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await snap(ar, label);
  }

  await ar.goto(origin + '/admin/finance');
  await focusShot('.cash-totals', 'collections-ar');

  console.log('PASS owner cash entry in browser and Arabic receipt history at 320px');
  const place = randomUUID();
  await db.query(
    "INSERT INTO service_places(id,kinds,name,governorate,area,phone,state,checked_at) VALUES($1,ARRAY['oil'],'Test Service','beirut','Test','+96176001015','listed',now())",
    [place],
  );
  const access = ops + 'booking/' + place;
  const authority = await owner.call(access);
  const dayAfter = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const grant = { company: sample.org, proof: 'BOOK-QA-99', until: dayAfter(14), stamp: authority.stamp };
  await supplier.call(access, grant, 404);
  await admin.call(access, grant, 404);
  await owner.call(access, { ...grant, stamp: '2010-01-01' }, 422);
  await owner.call(access, { ...grant, until: '2000-01-01' }, 422);
  await owner.call(access, { ...grant, proof: 'test@x.com' }, 422);
  await a.goto(origin + '/admin/places/' + place);
  await a.locator('[data-authorize] [name=company]').selectOption(sample.org);
  await a.locator('[name=proof]').fill(grant.proof);
  await a.locator('[data-authorize] [name=until]').fill(grant.until);
  await a.locator('[data-authorize] button').click();
  await a.locator('dialog [value=yes]').click();
  await a.locator('[data-revoke]').waitFor();
  const approved = await owner.call(access);
  assert.equal(approved.enabled, true);
  assert.equal(approved.expiry, grant.until);
  assert.ok(!JSON.stringify(approved).includes(grant.proof));
  await assert.rejects(web.query('SELECT evidence_ref FROM service_mandates'), { code: '42501' });
  await owner.call(access, grant, 409);
  const slot = { day: dayAfter(3), hour: 12, kind: 'oil' };
  const slots = 'supplier/places/' + approved.mandate + '/slots';
  await other.call(slots, slot, 409);
  const booking = await supplier.call(slots, slot);
  await driver.call('me/visits/' + booking.id, { state: 'requested' });
  await supplier.call('supplier/visits/' + booking.id, { state: 'accepted' });
  await a.reload();
  await a.locator('[data-revoke]').waitFor();
  await ar.goto(origin + '/admin/places/' + place);
  await focusShot('[data-booking]', 'booking-ar');
  await snap(a, 'booking-access-en');
  assert.equal((await owner.call(access)).upcoming, 1);
  await a.locator('[data-revoke]').click();
  await a.locator('dialog [value=yes]').click();
  await a.locator('[data-authorize]').waitFor();
  await supplier.call(slots, { ...slot, hour: 13 }, 409);
  assert.equal((await driver.call('me/visits'))[0].state, 'unavailable');
  assert.equal((await driver.call('me/visits'))[0].canRelease, true);
  await owner.call(access, grant);
  const nextMandate = (await owner.call(access)).mandate;
  const publishSlot = hour => supplier.call('supplier/places/' + nextMandate + '/slots', { ...slot, hour });
  const replacement = await publishSlot(slot.hour);
  const change = 'me/visits/' + replacement.id;
  await driver.call(change, { state: 'requested' }, 409);
  await d.goto(origin + '/services?kind=oil');
  const release = d.locator('[data-visit-state=unavailable] [data-release]');
  await release.scrollIntoViewIfNeeded();
  await snap(d, 'release-ar');
  await release.click();
  await d.locator('dialog [value=yes]').click();
  await release.waitFor({ state: 'detached' });
  assert.equal((await driver.call('me/visits'))[0].state, 'cancelled');
  await driver.call(change, { state: 'requested' });
  for (let h = 0; h < 10; h++) await publishSlot(h + 1);
  await d.reload();
  const provider = d.locator('[data-place="' + place + '"]');
  await provider.locator('details summary').click();
  assert.equal(await provider.locator('[data-openings] li').count(), 8);
  await provider.locator('[data-more-slots]').click();
  await provider.locator('[data-openings] li').nth(9).waitFor();
  assert.equal(await provider.locator('[data-openings] li').count(), 10);
  await db.query(
    "INSERT INTO service_places(kinds,name,governorate,area,phone,state,checked_at) SELECT ARRAY['oil'],'QA '||n,'bekaa','QA', '+96176'||(420000+n),'listed',now() FROM generate_series(1,62) n",
  );
  await d.reload();
  await d.locator('#where').selectOption('bekaa');
  await d.locator('[rel=next]').click();
  await d.locator('[rel=prev]').waitFor();
  assert.equal(await d.locator('[data-place]').count(), 2);
  await snap(d, 'services-page-two-ar');
  console.log(
    'PASS booking approval, revocation, explicit release, replacement, slots 9 and 10, directory page two',
  );
  await a.goto(origin + '/admin/operations?section=companies');
  await a.locator('[data-edit="-1"]').click();
  const form = a.locator('[data-editor] form');
  await form.locator('[name=name]').fill('Test Demo Coverage');
  await form.locator('[name=nameAr]').fill('تغطية تجريبية');
  await form.locator('[name=source]').fill('https://example.org/cover');
  await form.locator('[name=photo]').setInputFiles({ name: 'qa.jpg', mimeType: 'image/jpeg', buffer: data });
  await form.locator('[name=credit]').fill('QA image');
  await form.locator('[name=plan_m]').check();
  await form.locator('[name=until]').fill(dayAfter(14));
  await form.locator('[name=active]').check();
  await form.locator('[type=submit]').click();
  await a.getByText('Test Demo Coverage', { exact: false }).first().waitFor();
  const newCode = (await directory()).find(p => p.name === 'Test Demo Coverage').code;
  await d.goto(origin + '/insurance?type=m');
  await d.locator('[data-company="' + newCode + '"]').waitFor();
  const art = d.locator('[data-company="' + newCode + '"] img');
  await art.scrollIntoViewIfNeeded();
  await art.evaluate(img => img.decode());
  const record = (await owner.call(ops + 'companies?q=Test%20Demo')).items[0];
  await owner.call(ops + 'companies', {
    id: record.id,
    revision: record.revision,
    name: record.name,
    nameAr: record.nameAr,
    source: record.source,
    covers: record.covers,
    until: record.until,
    active: true,
    photo: 'remove',
  });
  assert.equal((await directory()).find(p => p.code === newCode).mark, null);
  assert.equal((await fetch(origin + '/v1/shop/insurer-mark/' + record.id)).status, 404);
  console.log('PASS insurer logo publication and removal across browsers');
  await a.goto(origin + '/admin/operations?section=terms');
  await a.locator('[data-edit="-1"]').click();
  await form.locator('[name=company]').selectOption(newCode);
  assert.equal(await form.locator('[name=cover]').inputValue(), 'm');
  await ar.goto(origin + '/admin/operations?section=companies&q=Test%20Demo');
  await ar.locator('[data-edit="0"]').click();
  await focusShot('[data-editor] [name=source]', 'insurer-ar');
  await ar.goto(origin + '/admin/operations?section=terms');
  await ar.locator('[data-edit="-1"]').click();
  await ar.locator('[data-editor] [name=company]').selectOption(newCode);
  await focusShot('[data-editor] [name=ceiling]', 'premium-ar');
  await ar.context().close();
  await snap(a, 'terms-console-en');
  console.log('PASS insurer enrollment in browser and eligible coverage in rate editor');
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
  const savedQuote = d.locator('[data-saved-quote="' + newCode + '"]');
  const companyCard = d.locator('[data-company="' + newCode + '"]');
  await companyCard.locator('details summary').click();
  await companyCard.locator('[name=premium]').fill('175');
  await companyCard.locator('[data-quote] .btn').click();
  await savedQuote.waitFor();
  await d.route('**/v1/shop/insurers', route => route.abort());
  await d.reload();
  await savedQuote.locator('[data-quote-availability]').waitFor();
  await d.unroute('**/v1/shop/insurers');
  await d.locator('[data-insurer-directory] [data-retry]').click();
  await companyCard.waitFor();
  await savedQuote.locator('[data-quote-availability]').waitFor({ state: 'detached' });
  const currentCompany = (await owner.call(ops + 'companies?q=Test%20Demo')).items[0];
  const { id, revision, name: companyName, nameAr, source, covers, until } = currentCompany;
  await owner.call(ops + 'companies', {
    id,
    revision,
    name: companyName,
    nameAr,
    source,
    covers,
    until,
    active: false,
  });
  await d.reload();
  await savedQuote.locator('[data-quote-availability]').waitFor();
  await savedQuote.scrollIntoViewIfNeeded();
  await snap(d, 'retained-quote-ar');
  await savedQuote.locator('[data-clear-saved-quote]').click();
  await savedQuote.waitFor({ state: 'detached' });
  await d.reload();
  await d.locator('[data-summary]').waitFor({ state: 'attached' });
  assert.equal(await savedQuote.count(), 0);
  console.log('PASS retained quote during directory outage, retry, delisting and persistent deletion');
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
  await d.goto(origin + '/parts/' + sample.part + '?offer=' + sample.id);
  await d.locator('.part-check summary').first().click();
  await d.locator('[data-request-fit]').click();
  await d.locator('[data-new]').waitFor();
  assert.equal(await d.locator('[name=reference]').inputValue(), normalized);
  assert.equal(await d.locator('[name=kind]').inputValue(), sample.kind);
  await d.locator('[data-new] button').click();
  await d.locator('article h3 bdi').getByText(normalized, { exact: true }).first().waitFor();
  await d.getByText('طلبك مفتوح', { exact: true }).waitFor();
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
  await testLostReply();
  async function testLostReply() {
    const page = await screen(driver, 390, 'en');
    const path = origin + '/order/' + sample.id + '?part=' + sample.part + '&n=1';
    await page.goto(path);
    await page.fill('#fullName', 'QA Customer');
    await page.fill('#phone', '01 234 567');
    await page.selectOption('#governorate', 'bekaa');
    await page.fill('#address', 'Original test street');
    let placed;
    await page.route(
      '**/v1/me/orders',
      async route => {
        const response = await route.fetch();
        assert.equal(response.status(), 201);
        placed = (await response.json()).data.id;
        await route.abort();
      },
      { times: 1 },
    );
    await page.locator('.checkout form .btn.wide').click();
    await page.locator('[data-problem] a[href="/orders"]').waitFor();
    assert.ok(placed);
    await page.reload();
    await page.fill('#address', 'Changed test street');
    await page.locator('.checkout form .btn.wide').click();
    const details = page.locator('form a[href="/orders/' + placed + '"]');
    await details.waitFor();
    await snap(page, 'retry-en');
    await details.click();
    assert.equal((await driver.call('me/orders/' + placed)).address, 'Original test street');
    assert.equal((await one('SELECT count(*)::int AS n FROM orders WHERE buyer_id=$1', [driver.id])).n, 2);
    console.log(
      'PASS lost response after real PostgreSQL commit, edited delivery address warned and no duplicate',
    );
  }
  await inspectRoutes();
  assert.deepEqual(errors, []);
  async function inspectRoutes() {
    const shared = await driver.call('me/cars/' + car + '/share', null, 200, 'POST');
    const examples = {
      '/parts/:id': sample.part,
      '/order/:offer': sample.id + '?part=' + sample.part + '&n=1',
      '/orders/:id': sale.id,
      '/garage/:id': car,
      '/garage/:id/expenses': car,
      '/supplier/parts/:id': sample.id,
      '/admin/parts/:id': sample.part,
      '/admin/places/:id': place,
      '/admin/suppliers/:id': sample.org,
      '/car/:token': shared.token,
    };
    const router = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8')
      .split('const routes = [')[1]
      .split('].map(')[0];
    const paths = Array.from(router.matchAll(/\[\s*'(\/[^']*)'/g), x => x[1]);
    assert.ok(paths.length >= 40);
    const tablet = await screen(driver, 768, 'ar');
    let buttons = 0,
      forms = 0,
      links = 0;
    for (const pattern of paths) {
      if (pattern.includes(':')) assert.ok(examples[pattern], pattern);
      const route = pattern.replace(/:\w+/, examples[pattern]);
      const page = pattern.startsWith('/admin') ? a : pattern.startsWith('/supplier') ? s : tablet;
      const response = await page.goto(origin + route);
      assert.equal(response.status(), 200, pattern);
      if (pattern === '/book') await page.waitForURL('**/garage/' + car);
      await page.waitForSelector('main:not([aria-busy]) h1, main > [role=alert]');
      if (pattern === '/library') {
        // The component samples are intentionally inaccessible to real customers.
        assert.equal(await page.locator('main > [role=alert]').count(), 1);
        await stop();
        await serve(true);
        await page.goto(origin + route);
        await page.waitForSelector('main:not([aria-busy]) h1');
        console.log('PASS design library gated in normal mode and available in demo');
      }
      assert.equal(await page.locator('main > [role=alert]').count(), 0, pattern);
      if (pattern === '/') {
        await page.locator('.road-photo .make-mark').waitFor();
        assert.equal(await page.locator('[data-add-photo]').getAttribute('href'), '/garage');
      }
      const summary = await page.evaluate(() => ({
        buttons: document.querySelectorAll('main button').length,
        links: document.querySelectorAll('main a[href]').length,
        forms: document.querySelectorAll('main form').length,
        overflow: document.documentElement.scrollWidth - innerWidth,
      }));
      assert.ok(summary.overflow <= 1, pattern + ' overflow ' + summary.overflow);
      buttons += summary.buttons;
      links += summary.links;
      forms += summary.forms;
      console.log('ROUTE', pattern, summary);
      if (
        [
          '/',
          '/garage',
          '/insurance',
          '/order/:offer',
          '/supplier/parts/:id',
          '/admin/orders',
          '/parts/:id',
        ].includes(pattern)
      ) {
        await snap(page, 'route-' + (pattern.slice(1).replace(/[^a-z]+/g, '-') || 'home'));
      }
    }
    await stop();
    await serve();
    await driver.call('me/cars/' + car + '/share', null, 200, 'DELETE');
    console.log(
      'PASS route smoke',
      paths.length,
      'rendered button, link, form counts',
      buttons,
      links,
      forms,
    );
  }
  await owner.call(ops + 'terms', { ...term, ...rate, active: false });
  assert.deepEqual(await driver.call('shop/terms'), []);
  await owner.call(ops + 'vehicles', { ...entry, ...v, revision: 2, listed: false, photo: 'remove' });
  assert.equal(await getCar(), undefined);
  await driver.call('me/vehicles', { variantId: v.id }, 422);
  await staffChecks();
  async function staffChecks() {
    const key = token + token;
    const session = 'admin/staff-session';
    await stop();
    await serve(false, createStaffAccess(web, key));
    await driver.call(session, null, 404);
    await owner.call(ops + 'access', null, 403);
    await owner.call('admin/access', null, 403);
    assert.equal((await owner.call(session)).status, 'enroll');
    await assert.rejects(web.query("UPDATE staff_factors SET scope='full'"), { code: '42501' });
    const factor = await enrollStaff(db, key, owner.id, 'full');
    assert.deepEqual(await owner.call(session), { status: 'code', scope: 'full' });
    const code = factor.generate();
    await owner.call(session, { code: 'x' }, 422);
    const submitted = await Promise.all(
      [1, 2].map(() =>
        fetch(origin + '/v1/' + session, {
          method: 'POST',
          headers: {
            cookie: owner.cookie,
            'X-App-Parts': '1',
            'X-Market': 'LB',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ code }),
        }).then(r => r.status),
      ),
    );
    assert.deepEqual(submitted.sort(), [200, 422]);
    assert.equal((await owner.call(ops + 'access')).owner, true);
    await db.query("UPDATE staff_factors SET valid_until=now()-interval '1 second' WHERE account_id=$1", [
      owner.id,
    ]);
    await owner.call(ops + 'access', null, 403);
    await owner.call(session, { code }, 422);
    const catalogue = await enrollStaff(db, key, owner.id, 'catalogue');
    await owner.call(session, { code: catalogue.generate() });
    await owner.call('admin/parts/' + sample.part);
    await owner.call('admin/orders', null, 404);
    await owner.call('admin/suppliers', null, 404);
    await owner.call(ops + 'access', null, 404);
    for (const scope of ['orders', 'network']) {
      const replacement = await enrollStaff(db, key, owner.id, scope);
      await owner.call('admin/parts/' + sample.part, null, 403);
      await owner.call(session, { code: replacement.generate() });
      await owner.call('admin/' + (scope === 'orders' ? 'orders' : 'suppliers'));
      await owner.call('admin/parts/' + sample.part, null, 404);
      await owner.call(ops + 'stock', {}, 404);
    }
    const second = await enrollStaff(db, key, admin.id, 'orders');
    const wrong = ['000000', '000001', '000002', '000003', '000004', '000005', '000006'].find(
      value => second.validate({ token: value, window: 2 }) === null,
    );
    for (let i = 0; i < 5; i++) await admin.call(session, { code: wrong }, 422);
    await admin.call(session, { code: second.generate() }, 429);
    await db.query("UPDATE staff_factors SET attempt_start=now()-interval '6 minutes' WHERE account_id=$1", [
      admin.id,
    ]);
    await admin.call(session, { code: second.generate() });
    const current = await enrollStaff(db, key, owner.id, 'full');
    await checkStaffUI(current);
    await stop();
    await serve(false, createStaffAccess(web, ''));
    assert.equal((await owner.call(session)).status, 'enroll');
    await owner.call(ops + 'access', null, 403);
    await stop();
    await serve(false, createStaffAccess(web, key));
    console.log(
      'PASS operator enrollment, full and limited staff, expiry, one use, five-attempt budget, replacement and missing key',
    );
  }
  async function checkStaffUI(current) {
    const page = await screen(owner, 390, 'ar');
    await page.goto(origin + '/admin');
    await page.locator('[data-staff-code]').waitFor();
    await snap(page, 'staff-auth-ar');
    await page.locator('#staff-code').fill(current.generate().replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]));
    await page.locator('[data-staff-code] button[type=submit]').click();
    await page.locator('[href="/admin/finance"]').waitFor();
    assert.equal((await owner.call(ops + 'access')).owner, true);
    await page.goto(origin + '/admin/log');
    await page.getByText('أكّد الدخول برمز المصادقة', { exact: false }).first().waitFor();
    await page.getByText('فعّل تطبيق المصادقة لحساب إداري', { exact: false }).first().waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS real authenticator step-up and activity log in Arabic on mobile');
  }
  await db.query('UPDATE admins SET granted_at=now() WHERE account_id=$1', [owner.id]);
  await owner.call(ops + 'access', null, 403);
  assert.equal((await owner.call('admin/staff-session')).status, 'enroll');
  await stop();
  await serve();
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
