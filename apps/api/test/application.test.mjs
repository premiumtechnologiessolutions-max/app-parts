import test from 'node:test';
import assert from 'node:assert/strict';
import { createApplication } from '../src/application.mjs';
test('HTTP to scoped repository vertical slice with test adapters', async t => {
  const id = '00000000-0000-0000-0000-000000000001';
  const server = createApplication({
    verifyToken: async token => (token === 'valid' ? { sub: 's' } : null),
    findAccount: async () => ({ id: 'a', status: 'active' }),
    client: {
      query: async (sql, args) => {
        assert.deepEqual(args, [id, 'a']);
        return { rows: [{ id, ownerId: 'a', variantId: 'v', nickname: 'Car' }] };
      },
    },
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port + '/v1/vehicles/' + id;
  const denied = await fetch(url);
  assert.equal(denied.status, 401);
  assert.ok((await denied.json()).error.requestId);
  const allowed = await fetch(url, { headers: { Authorization: 'Bearer valid' } });
  assert.equal(allowed.status, 200);
  assert.deepEqual(await allowed.json(), { data: { id, variantId: 'v', nickname: 'Car' } });
});
