import test from 'node:test';
import assert from 'node:assert/strict';
import { createCatalogRoute } from '../src/catalog-route.mjs';
const id = '00000000-0000-0000-0000-000000000001';
const route = createCatalogRoute({
  client: {
    query: async (sql, args) => {
      assert.deepEqual(args, ['BMW', null, 2020, null, 2]);
      return { rows: [{ id }, { id: 'next' }] };
    },
  },
});
test('bounded catalog pagination', async () => {
  const r = await route({ url: '/v1/catalog/vehicles?make=BMW&year=2020&limit=1', method: 'GET' });
  assert.equal(r.status, 200);
  assert.equal(r.body.nextCursor, id);
  assert.equal(r.body.data.length, 1);
});
test('reject malformed or duplicate filters', async () => {
  for (const q of ['limit=0', 'year=bad', 'make=a&make=b', 'after=bad', 'unknown=x'])
    assert.equal((await route({ url: '/v1/catalog/vehicles?' + q, method: 'GET' })).status, 400);
});
test('reject unsupported method', async () =>
  assert.equal((await route({ url: '/v1/catalog/vehicles', method: 'POST' })).status, 405));
