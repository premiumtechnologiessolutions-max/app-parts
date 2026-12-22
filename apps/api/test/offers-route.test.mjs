import test from 'node:test';
import assert from 'node:assert/strict';
import { createOffersRoute } from '../src/offers-route.mjs';
const id = '00000000-0000-0000-0000-000000000001',
  url = '/v1/catalog/parts/' + id + '/offers';
test('offers scoped to currency and available inventory', async () => {
  const route = createOffersRoute({
    client: {
      query: async (sql, args) => {
        assert.deepEqual(args, [id, 'USD']);
        assert.match(sql, /i.on_hand>i.reserved/);
        return { rows: [{ unitMinor: '1200' }] };
      },
    },
  });
  assert.equal((await route({ url: url + '?currency=USD', method: 'GET' })).body.data[0].unitMinor, '1200');
});
test('reject missing or duplicate currency', async () => {
  const route = createOffersRoute({ client: {} });
  for (const suffix of ['', '?currency=USD&currency=LBP'])
    assert.equal((await route({ url: url + suffix, method: 'GET' })).status, 400);
});
