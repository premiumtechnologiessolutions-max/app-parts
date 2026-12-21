import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrderRead } from '../src/order-read.mjs';
const id = '00000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' };
test('order read scoped to buyer', async () => {
  const read = createOrderRead({
    query: async (sql, args) => {
      assert.match(sql, /o.buyer_id=\$2/);
      assert.deepEqual(args, [id, id]);
      return { rows: [{ id }] };
    },
  });
  assert.equal((await read(ctx, id)).id, id);
});
test('missing or foreign order hidden', async () =>
  assert.rejects(createOrderRead({ query: async () => ({ rows: [] }) })(ctx, id), { status: 404 }));
