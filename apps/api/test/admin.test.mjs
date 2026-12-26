import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createApplication } from '../src/application.mjs';
import { createAdmin } from '../src/admin.mjs';
import { createShop } from '../src/shop.mjs';
import { newToken, hashToken } from '../src/session.mjs';

const id = '00000000-0000-4000-8000-000000000001',
  ctx = { accountId: id };
/** A database that knows this device as an admin, and answers everything else with `query`. */
const admin = query =>
  createAdmin({
    query: async (sql, args) =>
      /FROM admins WHERE account_id/.test(sql) ? { rows: [{ name: 'A' }] } : query(sql, args),
  });
const untouched = () => assert.fail('queried');
const failing = (code, detail) => () => {
  throw Object.assign(new Error('x'), { code, detail });
};

test('to anyone but an admin every address answers 404, before the request is even read', async t => {
  const asked = [];
  const server = createApplication({
    client: {
      query: async sql => {
        if (sql.includes('customer_sessions')) return { rows: [{ id, status: 'active' }] };
        asked.push(sql);
        return { rows: [] };
      },
    },
    logger: { error() {} },
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise(r => (server.closeAllConnections(), server.close(r))));
  const headers = {
    Cookie: `ap_session=${newToken()}`,
    'X-App-Parts': '1',
    'Content-Type': 'application/json',
  };
  const source = readFileSync(new URL('../src/app-routes.mjs', import.meta.url), 'utf8');
  const paths = [
    ['GET', ''],
    ...[
      'orders',
      'parts',
      `parts/${id}`,
      'suppliers',
      `suppliers/${id}`,
      'places',
      `places/${id}`,
      'searches',
      'errors',
      'log',
      'access',
    ].map(p => ['GET', p]),
    ...[`orders/${id}/close`, `parts/${id}/fitment`, `parts/${id}/retract`, `parts/${id}/hidden`].map(p => [
      'POST',
      p,
    ]),
    ...[
      'suppliers',
      `suppliers/${id}/status`,
      `suppliers/${id}/invite`,
      'searches/forget',
      'errors/settle',
    ].map(p => ['POST', p]),
    ['PUT', `parts/${id}`],
    ['POST', 'places'],
    ['PUT', `places/${id}`],
    ['DELETE', `places/${id}`],
    ['DELETE', `suppliers/${id}/devices/${id}`],
    ['DELETE', `access/${id}`],
  ];
  // One line of the route table for each address above, and one for redeeming a link.
  assert.equal(source.match(/=> admin\.\w+\(/g).length, paths.length + 1);
  for (const [method, path] of paths) {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/v1/admin${path && '/' + path}`, {
      method,
      headers,
      body: ['POST', 'PUT'].includes(method) ? '{"nonsense":1}' : undefined,
    });
    assert.deepEqual([r.status, (await r.json()).error.code], [404, 'NOT_FOUND'], `${method} ${path}`);
  }
  assert.ok(
    asked.every(sql => /^SELECT name FROM admins/.test(sql)),
    'nothing was looked up for them',
  );
});
test('the directory’s side of it reads places and reports, and says nothing about who sent them', () => {
  const sql = readFileSync(new URL('../src/admin-places.mjs', import.meta.url), 'utf8');
  assert.deepEqual([...new Set(sql.match(/(?<=FROM )\w+/g))].sort(), ['place_reports', 'service_places']);
  assert.doesNotMatch(sql, /suggested_by|account_id/);
});
test('nothing here can show who an order is for', () => {
  const sql = readFileSync(new URL('../src/admin.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(
    sql,
    /full_name|c\.phone|c\.address|c\.note|governorate|buyer_id|c\.variant_id|engine_said/,
  );
});
test('wrong input is refused before the database', async () => {
  const a = admin(untouched);
  const good = { cars: [id], status: 'verified', source: 'Bosch 2024 p. 1' };
  for (const [change, code] of [
    [{ cars: [] }, 'NO_CARS'],
    [{ cars: ['x'] }, 'NO_CARS'],
    [{ cars: Array(301).fill(id) }, 'NO_CARS'],
    [{ source: ' ' }, 'INVALID_SOURCE'],
    [{ status: 'maybe' }, 'INVALID_VERDICT'],
    [{ reviewed: true }, 'INVALID_REVIEW'],
  ])
    await assert.rejects(a.review(ctx, id, { ...good, ...change }), { code });
  await assert.rejects(a.review(ctx, 'x', good), { status: 404 });
  await assert.rejects(a.closeOrder(ctx, id, {}), { code: 'INVALID_STEP' });
  await assert.rejects(a.hidePart(ctx, id, { hidden: 'yes' }), { code: 'INVALID_REVIEW' });
  await assert.rejects(a.supplierStatus(ctx, id, { status: 'pending' }), { code: 'INVALID_REVIEW' });
  await assert.rejects(a.addSupplier(ctx, { shopName: '', phone: '12' }), {
    status: 422,
    fields: { shopName: 'INVALID_SHOP_NAME', phone: 'INVALID_PHONE' },
  });
  await assert.rejects(a.orders(ctx, new URLSearchParams('show=all')), { code: 'INVALID_FILTER' });
});
test('database answers become ones the screen can explain', async () => {
  const review = { cars: [id], status: 'verified', source: 'Bosch 2024' };
  for (const [code, wanted] of [
    ['42501', { status: 404 }],
    ['P0002', { status: 404 }],
    ['23503', { code: 'UNKNOWN_REFERENCE' }],
    ['40001', { code: 'ADMIN_CONFLICT', status: 409 }],
  ])
    await assert.rejects(admin(failing(code)).review(ctx, id, review), wanted);
  await assert.rejects(admin(failing('AP008', id)).addSupplier(ctx, { shopName: 'Shop' }), {
    code: 'ALREADY_EXISTS',
    fields: { id },
  });
  await assert.rejects(admin(failing('XX000')).review(ctx, id, review), { code: 'XX000' });
});
test('a supplier link leaves the server once; only its digest is stored', async () => {
  let args;
  const { token } = await admin(async (_, a) => ((args = a), { rows: [{ until: 'soon' }] })).inviteSupplier(
    ctx,
    id,
  );
  assert.ok(args[2].equals(hashToken(token)));
  assert.ok(!args.includes(token));
});
test('saving a part without a description keeps the one it has', async () => {
  const sent = async input => {
    let args;
    await admin(async (_, a) => ((args = a), { rows: [{}] })).savePart(ctx, id, input);
    return args.slice(2);
  };
  const p = { kind: 'fuse', maker: 'Demo', number: 'ab-1' };
  assert.deepEqual(await sent(p), ['fuse', 'Demo', 'AB-1', null]);
  assert.deepEqual(await sent({ ...p, description: 'Front | x' }), ['fuse', 'Demo', 'AB-1', 'Front / x']);
  assert.deepEqual(await sent({ kind: 'fuse', maker: 'Demo', unnumbered: true }), [
    'fuse',
    'Demo',
    null,
    null,
  ]);
});
test('a search that found nothing is counted, unless it may be about a person or was only narrowed', async () => {
  const noted = [];
  const shop = createShop({ query: async (_, [term]) => (noted.push(term), { rows: [] }) });
  const miss = q => shop.noteMiss(new URLSearchParams(q));
  for (const q of ['04465-02220', '  Turbo   XL ', 'تيربو']) await miss({ q });
  await miss({ q: 'zzz', variant: id });
  assert.deepEqual(noted, ['04465-02220', 'turbo xl', 'تيربو', 'zzz']);
  for (const q of [
    '70 123 456',
    '+961 3 123456',
    'a@b.com',
    'smell gas',
    'ريحة بنزين',
    'x',
    'z'.repeat(41),
    'fren',
  ])
    await miss({ q });
  await miss({ q: 'zzz', condition: 'used' });
  await miss({});
  assert.equal(noted.length, 4);
  await assert.rejects(
    shop.noteMiss(new URLSearchParams({ q: 'zzz' }), () => {
      throw new Error('slow down');
    }),
  );
  assert.equal(noted.length, 4);
});
