import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createApplication } from '../src/application.mjs';
import { loadSite, moduleGraph } from '../src/static-site.mjs';
import { newToken } from '../src/session.mjs';
import { createRateLimiter } from '../src/rate-limit.mjs';
const account = '00000000-0000-4000-8000-000000000001',
  offer = '00000000-0000-4000-8000-000000000002';
async function start(t, query = async () => ({ rows: [] }), limit) {
  const client = {
    query: async (sql, args) =>
      sql.includes('customer_sessions') ? { rows: [{ id: account, status: 'active' }] } : query(sql, args),
  };
  const server = createApplication({
    client,
    logger: { error() {} },
    limit,
    site: await loadSite(fileURLToPath(new URL('../../web/public', import.meta.url))),
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(
    () =>
      new Promise(r => {
        server.closeAllConnections();
        server.close(r);
      }),
  );
  return (path, o = {}) => fetch(`http://127.0.0.1:${server.address().port}${path}`, o);
}
const headers = {
  Cookie: `ap_session=${newToken()}`,
  'X-App-Parts': '1',
  'Content-Type': 'application/json',
};
const order = {
  requestId: account,
  offerId: offer,
  quantity: 1,
  version: 0,
  fullName: 'Rana',
  phone: '70 123 456',
  governorate: 'beirut',
  address: 'Hamra, main street',
};
test('order input is checked field by field and prices are never accepted', async t => {
  const call = await start(t, () => assert.fail('queried'));
  for (const [change, code] of [
    [{ phone: '12' }, 'INVALID_PHONE'],
    [{ fullName: ' ' }, 'INVALID_NAME'],
    [{ governorate: 'paris' }, 'INVALID_GOVERNORATE'],
    [{ address: 'x' }, 'INVALID_ADDRESS'],
    [{ unitMinor: 1 }, 'INVALID_ORDER'],
    [{ quantity: 0 }, 'INVALID_ORDER'],
  ]) {
    const r = await call('/v1/me/orders', {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...order, ...change }),
    });
    assert.equal((await r.json()).error.code, code);
  }
});
test('every wrong field is named in one answer', async t => {
  const call = await start(t, () => assert.fail('queried'));
  const body = JSON.stringify({ ...order, fullName: '', phone: '12', governorate: '', address: '' });
  const r = await call('/v1/me/orders', { method: 'POST', headers, body });
  assert.equal(r.status, 422);
  const { code, fields } = (await r.json()).error;
  assert.deepEqual(
    [code, fields],
    [
      'INVALID_NAME',
      {
        fullName: 'INVALID_NAME',
        phone: 'INVALID_PHONE',
        governorate: 'INVALID_GOVERNORATE',
        address: 'INVALID_ADDRESS',
      },
    ],
  );
});
test('fixing the form a dozen times still lets the order through, and sessions already open are free', async t => {
  const call = await start(t, async () => ({ rows: [{ id: offer }] }), createRateLimiter());
  const send = body => call('/v1/me/orders', { method: 'POST', headers, body: JSON.stringify(body) });
  for (let i = 0; i < 12; i++) {
    assert.equal((await call('/v1/session', { method: 'POST', headers })).status, 201);
    assert.equal((await send({ ...order, phone: '12' })).status, 422);
  }
  assert.equal((await send(order)).status, 201);
});
test('finished orders and new devices are still counted per address', async t => {
  const call = await start(t, async () => ({ rows: [{ id: offer }] }), createRateLimiter());
  const last = async (n, send) => {
    for (let i = 0; i < n; i++) assert.equal((await send()).status, 201);
    const r = await send();
    assert.equal(r.status, 429);
    assert.equal(r.headers.get('retry-after'), '60');
  };
  await last(20, () => call('/v1/me/orders', { method: 'POST', headers, body: JSON.stringify(order) }));
  const anonymous = { 'X-App-Parts': '1' };
  await last(30, () => call('/v1/session', { method: 'POST', headers: anonymous }));
});
test('part filters are checked before the database is asked', async t => {
  const call = await start(t, () => assert.fail('queried'));
  for (const q of [
    'kind=nope',
    'condition=broken',
    'fit=mine',
    'fit=reviewed',
    'fit=verified&variant=' + offer,
    'sort=price',
    'page=0',
    'page=-1',
    'page=1.1',
    'page=0001',
    'page=1&page=2',
    'page=&page=2',
    'page=999999999',
  ])
    assert.equal((await call('/v1/shop/parts?' + q)).status, 400, q);
});
test('years need a make and a model, and every car carries its own id', async t => {
  let args;
  const call = await start(t, async (_, a) => {
    args = a;
    return { rows: [{ id: offer, year: 2016, engine: '' }] };
  });
  for (const q of ['', '?make=Kia', '?make=Kia&model=Rio&year=2016'])
    assert.equal((await call('/v1/shop/vehicles/years' + q)).status, 400, q);
  const r = await call('/v1/shop/vehicles/years?make=Kia&model=Rio');
  assert.deepEqual((await r.json()).data, [{ id: offer, year: 2016, engine: '' }]);
  assert.deepEqual(args, ['Kia', 'Rio']);
});
test('the stock answer is one lowest price per kind', async t => {
  const call = await start(t, async () => ({ rows: [{ kind: 'radiator', fromMinor: '9200' }] }));
  assert.deepEqual((await (await call('/v1/shop/stock')).json()).data, { radiator: '9200' });
  assert.equal((await call('/v1/shop/stock?variant=x')).status, 400);
});
test('a valid order reaches the database normalised and scoped to the session', async t => {
  let args;
  const call = await start(t, async (_, a) => {
    args = a;
    return { rows: [{ id: offer }] };
  });
  const r = await call('/v1/me/orders', { method: 'POST', headers, body: JSON.stringify(order) });
  assert.equal(r.status, 201);
  assert.equal(args[0], account);
  assert.equal(args[9], '+96170123456');
});
test('forged cross-site writes are refused', async t => {
  const call = await start(t, () => assert.fail('queried')),
    h = { ...headers };
  delete h['X-App-Parts'];
  for (const p of ['/v1/me/orders', '/v1/me/vehicles'])
    assert.equal((await call(p, { method: 'POST', headers: h, body: '{}' })).status, 403, p);
});
test('personal routes need a session; methods are explicit', async t => {
  const call = await start(t);
  assert.equal((await call('/v1/me/orders')).status, 401);
  const r = await call('/v1/me', { method: 'DELETE' });
  assert.equal(r.status, 405);
  assert.equal(r.headers.get('allow'), 'GET');
});
test('push routes exist only when the server has keys, and the desk needs a session', async t => {
  const call = await start(t);
  assert.equal((await (await call('/v1/shop/config')).json()).data.pushKey, null);
  assert.equal((await call('/v1/me/push', { method: 'POST', headers, body: '{}' })).status, 404);
  for (const p of ['/v1/supplier/waiting', '/v1/supplier/offers', '/v1/supplier/offers/' + offer])
    assert.equal((await call(p)).status, 401, p);
});
test('a phone keeps a release for good, and the page names every module it needs', async t => {
  const call = await start(t);
  const page = await call('/');
  assert.equal(page.headers.get('cache-control'), 'no-cache');
  const text = await page.text();
  const named = [...text.matchAll(/(?:href|src)="(\/r\/[^"]+)"/g)].map(m => m[1]);
  assert.ok(named.length > 20 && named.some(p => p.endsWith('/js/app.js')));
  assert.equal(new Set(named).size, named.length);
  assert.doesNotMatch(named.join(), /admin|supplier|library/, 'customers do not download the other sides');
  for (const path of named) {
    const r = await call(path);
    assert.deepEqual([r.status, /immutable/.test(r.headers.get('cache-control'))], [200, true], path);
    if (!path.endsWith('.css'))
      for (const [, to] of (await r.text()).matchAll(/\bfrom\s*['"](\.[^'"]+)/g))
        assert.ok(named.includes(new URL(to, 'http://x' + path).pathname), `${path} waits for ${to}`);
  }
  // A page from before the last release still works, but must not remember today's file under yesterday's name.
  const old = await call('/r/yesterday/js/app.js');
  assert.deepEqual([old.status, old.headers.get('cache-control')], [200, 'no-cache']);
  for (const p of ['/r/yesterday/js/nope.js', '/r/x/index.html', '/r/x/img/../../package.json'])
    assert.notEqual((await call(p)).headers.get('cache-control'), 'public, max-age=31536000, immutable', p);
  assert.equal((await call('/r/yesterday/js/nope.js')).status, 404);
});
test('a missing module stops the server from starting instead of the app from opening', () =>
  assert.throws(
    () => moduleGraph(new Map([['/a.js', { body: Buffer.from("import './b.js';") }]]), '/a.js'),
    /b\.js/,
  ));
test('text travels small, and the smaller coding wins', async t => {
  const call = await start(t);
  const size = async coding => {
    const r = await call('/js/locales/ar.js', { headers: { 'Accept-Encoding': coding } });
    assert.equal(r.headers.get('content-encoding'), coding === 'identity' ? null : coding.split(',')[0]);
    assert.match(await r.text(), /export const ar/);
    return Number(r.headers.get('content-length'));
  };
  const [plain, gzip, br] = [await size('identity'), await size('gzip'), await size('br, gzip')];
  assert.ok(br < gzip && gzip < plain / 2);
});
test('the first answer carries everything the first screen needs, and nothing personal without a session', async t => {
  const call = await start(t, async sql => ({ rows: /EXISTS/.test(sql) ? [{ yes: true }] : [] }));
  const ask = async h => (await (await call('/v1/shop/config', { headers: h })).json()).data;
  assert.equal((await ask({})).me, null);
  assert.deepEqual((await ask(headers)).me, { garage: [], suppliers: [], admin: null, ordering: true });
});
test('site serves screens and assets with a strict policy, and nothing outside its folder', async t => {
  const call = await start(t);
  const page = await call('/parts?zone=brakes');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
  assert.ok(!/unsafe/.test(page.headers.get('content-security-policy')));
  const css = await call('/css/base.css');
  assert.equal(
    (await call('/css/base.css', { headers: { 'If-None-Match': css.headers.get('etag') } })).status,
    304,
  );
  for (const p of ['/missing.js', '/..%2f..%2fapi%2fpackage.json', '/v1/nope'])
    assert.equal((await call(p)).status, 404, p);
});
