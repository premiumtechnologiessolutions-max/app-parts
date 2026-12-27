// A local rehearsal with real orders in a newly created database. No production entry point imports this.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createApplication } from '../../apps/api/src/application.mjs';
import { loadSite } from '../../apps/api/src/static-site.mjs';
import { createRateLimiter } from '../../apps/api/src/rate-limit.mjs';
import { verifyInstallation } from '../../apps/api/src/installation.mjs';
import { readSessionCookie } from '../../apps/api/src/session.mjs';
import { grantTables } from '../table-rights.mjs';
import { carId } from '../../packages/catalog/variants.mjs';
import { models } from './cars.js';

const host = '127.0.0.2',
  port = Number(process.env.STUDIO_PORT || 35870);
const origin = 'http://' + host + ':' + port;
const url = new URL(process.env.DATABASE_URL);
if (
  process.env.NODE_ENV === 'production' ||
  process.env.DEMO_DATA !== '1' ||
  !['localhost', '127.0.0.1'].includes(url.hostname) ||
  url.search ||
  !Number.isInteger(port) ||
  port < 1024 ||
  port > 65535
)
  throw Error('Use a local development PostgreSQL URL, DEMO_DATA=1 and a free local port.');
const dbName = 'rehearsal_' + randomUUID().replaceAll('-', '');
const owner = new pg.Client({ connectionString: url.href });
let db,
  pool,
  app,
  created = false,
  role = false,
  closed = false;
const shopCookies = [];
const cli = (file, ...args) =>
  execFileSync(process.execPath, ['scripts/' + file + '.mjs', ...args], {
    encoding: 'utf8',
    env: { ...process.env, MARKET_CODE: 'LB', DATABASE_URL: url.href },
  });
async function stop() {
  if (closed) return;
  closed = true;
  if (app?.listening) await new Promise(resolve => app.close(resolve));
  await pool?.end();
  await db?.end();
  if (created) await owner.query('DROP DATABASE ' + dbName);
  if (role) await owner.query('DROP ROLE ' + dbName);
  await owner.end();
}
async function request(cookie, path, body, method = body ? 'POST' : 'GET') {
  const result = await fetch(origin + path, {
    method,
    headers: { cookie, 'X-App-Parts': '1', 'X-Market': 'LB', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(9000),
  });
  const payload = await result.json();
  if (!result.ok) throw Object.assign(Error(payload.error?.code || 'API failed'), { status: result.status });
  return payload.data;
}
async function prepare() {
  // These three demonstration years belong to the pictured generations. Never infer a real fit from a photograph.
  for (const car of models) {
    const variant = carId(car.make, car.model, car.year);
    await db.query(
      `WITH inserted AS (
 INSERT INTO fitment_evidence(id,part_id,variant_id,source,revision,status,reviewed)
 SELECT gen_random_uuid(),id,$1,'demo','1','verified',true FROM parts
 WHERE kind IN ('brake_pads','oil_filter','headlamp') AND part_number LIKE 'DEMO-%'
 RETURNING id)
 INSERT INTO documented_fitment(evidence_id,source_id,source_locator)
 SELECT inserted.id,s.id,'Rehearsal fixture' FROM inserted CROSS JOIN catalogue_sources s WHERE s.publisher='DEMO · Test catalogue'`,
      [variant],
    );
  }
  const { rows } = await db.query("SELECT id,name FROM organizations WHERE status='active' ORDER BY id");
  if (rows.length !== 3) throw Error('Unexpected demonstration suppliers');
  for (const [index, org] of rows.entries()) {
    const token = cli('invite-supplier', org.name, origin).trim().split('#invite=')[1];
    const session = await fetch(origin + '/v1/session', { method: 'POST', headers: { 'X-App-Parts': '1' } });
    if (!session.ok) throw Error('Could not start the rehearsal');
    const cookie = session.headers.get('set-cookie').split(';')[0];
    await request(cookie, '/v1/supplier/invites/redeem', { token });
    await request(cookie, '/v1/supplier/shops/' + org.id, { phone: '01 000 01' + index }, 'PUT');
    shopCookies.push({ name: org.name, cookie });
  }
}
// The browser cannot act on another driver's order, set a supplier id, read the inbox or redeem a shop login.
async function seller(req, res) {
  const end = status => {
    res.writeHead(status, { 'Cache-Control': 'no-store' });
    res.end();
    return true;
  };
  if (
    req.method !== 'POST' ||
    req.headers.origin !== origin ||
    req.headers['x-app-parts'] !== '1' ||
    req.headers['content-type'] !== 'application/json' ||
    !readSessionCookie(req.headers.cookie)
  )
    return end(403);
  let raw = '';
  for await (const bytes of req) {
    raw += bytes;
    if (raw.length > 500) return end(413);
  }
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return end(400);
  }
  const { id, step, delivery, version } = input || {};
  if (
    typeof id !== 'string' ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id) ||
    !['stock', 'confirm', 'shipped', 'delivered', 'declined'].includes(step) ||
    !Number.isSafeInteger(version)
  )
    return end(400);
  if (step === 'confirm' && !['0', '2.50', '5.00'].includes(delivery)) return end(400);
  try {
    const order = await request(req.headers.cookie, '/v1/me/orders/' + id);
    const shop = shopCookies.find(x => x.name === order.supplier);
    if (!shop || order.id !== id || order.version !== version) return end(409);
    if (step === 'stock') {
      const items = await request(shop.cookie, '/v1/supplier/offers');
      const matching = items.filter(row => row.partId === order.partId && row.condition === order.condition);
      if (matching.length !== 1) return end(409);
      const { onHand, reserved } = matching[0];
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ onHand, reserved }));
      return true;
    }
    const confirm = step === 'confirm';
    await request(
      shop.cookie,
      '/v1/supplier/orders/' + id + (confirm ? '/confirm' : '/advance'),
      confirm ? { version, delivery } : { version, step },
    );
    return end(204);
  } catch (e) {
    return end(e.status >= 400 && e.status < 500 ? e.status : 503);
  }
}
const files = new Map([
  ['/demo', ['index.html', 'text/html']],
  ['/demo.css', ['demo.css', 'text/css']],
  ['/demo.js', ['demo.js', 'text/javascript']],
  ['/cars.js', ['cars.js', 'text/javascript']],
]);
async function boot() {
  await owner.connect();
  await owner.query('CREATE DATABASE ' + dbName);
  created = true;
  url.pathname = '/' + dbName;
  cli('migrate');
  cli('seed-demo');
  db = new pg.Client({ connectionString: url.href });
  await db.connect();
  const password = randomUUID();
  await db.query(`CREATE ROLE ${dbName} LOGIN PASSWORD '${password}'`);
  role = true;
  await grantTables(db, 'LB', dbName);
  const web = new URL(url.href);
  web.username = dbName;
  web.password = password;
  pool = new pg.Pool({
    connectionString: web.href,
    max: 8,
    statement_timeout: 5000,
    onConnect: c => verifyInstallation(c, 'LB'),
  });
  pool.on('error', () => console.warn('Idle demo connection closed'));
  const site = await loadSite(fileURLToPath(new URL('../../apps/web/public', import.meta.url)));
  const studio = async (req, res, describe) => {
    if (req.headers.host !== host + ':' + port) {
      res.writeHead(403);
      res.end();
      return true;
    }
    if (req.url === '/demo-action') return seller(req, res);
    const file = files.get(req.url);
    if (!file || req.method !== 'GET') return site(req, res, describe);
    const body = await readFile(new URL(file[0], import.meta.url));
    res.writeHead(200, {
      'Content-Type': file[1] + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
    });
    res.end(body);
    return true;
  };
  app = createApplication({
    client: pool,
    site: studio,
    limit: createRateLimiter(),
    demo: true,
    version: { release: site.release, since: new Date().toISOString() },
  });
  app.listen(port, host);
  await once(app, 'listening');
  await prepare();
  await db.end();
  db = null;
  console.log('961 Studio ready ' + origin + '/demo');
}
try {
  await boot();
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.once(signal, () => void stop());
  if (process.send) {
    process.send('ready');
    process.on('message', s => {
      if (s === 'stop') stop().finally(() => process.disconnect());
    });
    process.once('disconnect', () => void stop());
  }
} catch (e) {
  console.error('Local rehearsal failed:', e.code || e.message);
  await stop();
  process.exitCode = 1;
}
