import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { createApplication } from '../src/application.mjs';
import { readConfig } from '../src/config.mjs';
import { packs, deployment } from '../../../packages/domain/src/market.mjs';
import { createAppRoutes } from '../src/app-routes.mjs';
async function run(t, installation) {
  const client = {
    query() {
      assert.fail('Unexpected account lookup');
    },
  };
  const server = createApplication({ client, installation });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return (path, opts = {}) =>
    fetch('http://127.0.0.1:' + server.address().port + path, {
      ...opts,
      headers: { cookie: 'session=fixture', ...opts.headers },
    });
}
test('country guard runs before authentication, including for old clients', async t => {
  const get = await run(t, deployment());
  for (const path of ['/markets/ZZ', '/markets/962', '/markets/LB/x'])
    assert.equal((await get(path)).status, 404);
  assert.equal((await get('/v1/shop/config?market=LB&market=JO')).status, 409);
  assert.equal((await get('/v1/session', { method: 'POST', headers: { 'X-Market': 'JO' } })).status, 409);
  for (const p of packs)
    for (const lang of ['en', 'ar']) {
      const r = await get('/markets/' + p.code + '?lang=' + lang);
      assert.equal(r.status, 200);
      assert.equal(r.headers.get('set-cookie'), null);
      const body = await r.text();
      assert.ok(body.includes(p.brand) && body.includes(p.zone) && body.includes(p.localCurrency.code));
      assert.doesNotMatch(body, /<script|tel:|session=fixture/);
    }
});
test('each preview rejects private, public, static shell and write paths', async t => {
  for (const p of packs.slice(1)) {
    const get = await run(t, deployment(p.code, 'preview'));
    assert.equal((await get('/')).headers.get('x-market'), p.code);
    for (const path of ['/v1/shop/config', '/v1/me', '/roadside', '/sw.js', '/js/app.js', '/v1/shop/parts'])
      assert.equal((await get(path)).status, 403);
    assert.equal((await get('/v1/session', { method: 'POST' })).status, 403);
    assert.equal((await get('/health/live')).status, 200);
  }
  const env = { DATABASE_URL: 'postgres://localhost/db', MARKET_CODE: 'JO', MARKET_MODE: 'preview' };
  for (const extra of [
    { DEMO_DATA: '1' },
    { PHONE_CODES: 'whatsapp' },
    { MARKET_MODE: 'active' },
    { MARKET_CODE: '962' },
  ])
    assert.throws(() => readConfig({ ...env, ...extra }));
});
test('no dispatch or coordinates when there is no dispatcher', async () => {
  const route = createAppRoutes({
    client: {
      query() {
        assert.fail();
      },
    },
    authenticate: async () => ({ accountId: 'test' }),
  });
  const result = await route({ method: 'POST', url: '/v1/me/roadside', headers: {} });
  assert.equal(result.status, 503);
  assert.equal(result.body.error.code, 'DISPATCH_UNAVAILABLE');
});
