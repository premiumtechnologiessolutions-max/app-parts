import test from 'node:test';
import assert from 'node:assert/strict';
import { createPartsRoute } from '../src/parts-route.mjs';
const id = '00000000-0000-0000-0000-000000000001',
  variant = '00000000-0000-0000-0000-000000000002';
const route = createPartsRoute({
  client: {
    query: async sql =>
      sql.includes('fitment_evidence') ? { rows: [] } : { rows: [{ id, partNumber: 'A1' }] },
  },
});
test('missing evidence remains unknown', async () => {
  const r = await route({ url: '/v1/catalog/parts?q=brake&variant=' + variant, method: 'GET' });
  assert.equal(r.body.data[0].fitment.status, 'unknown');
});
test('invalid filters rejected', async () => {
  for (const q of ['q=', 'q=x&limit=0', 'q=x&variant=bad', 'q=x&q=y'])
    assert.equal((await route({ url: '/v1/catalog/parts?' + q, method: 'GET' })).status, 400);
});
test('no fitment claim without selected variant', async () =>
  assert.equal(
    (await route({ url: '/v1/catalog/parts?q=A1', method: 'GET' })).body.data[0].fitment,
    undefined,
  ));
