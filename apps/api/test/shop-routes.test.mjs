import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createApplication } from '../src/application.mjs';
import { loadSite } from '../src/static-site.mjs';
import { newToken } from '../src/session.mjs';
const account = '00000000-0000-4000-8000-000000000001',
  offer = '00000000-0000-4000-8000-000000000002';
async function start(t, query = async () => ({ rows: [] })) {
  const client = {
    query: async (sql, args) =>
      sql.includes('customer_sessions') ? { rows: [{ id: account, status: 'active' }] } : query(sql, args),
  };
  const server = createApplication({
    client,
    verifyToken: async () => null,
    findAccount: async () => null,
    logger: { error() {} },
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
test('forged cross-site writes are refused, including on older routes', async t => {
  const call = await start(t, () => assert.fail('queried')),
    h = { ...headers };
  delete h['X-App-Parts'];
  for (const p of ['/v1/me/orders', '/v1/vehicles'])
    assert.equal((await call(p, { method: 'POST', headers: h, body: '{}' })).status, 403, p);
});
test('personal routes need a session; methods are explicit', async t => {
  const call = await start(t);
  assert.equal((await call('/v1/me/orders')).status, 401);
  const r = await call('/v1/me', { method: 'DELETE' });
  assert.equal(r.status, 405);
  assert.equal(r.headers.get('allow'), 'GET');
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
