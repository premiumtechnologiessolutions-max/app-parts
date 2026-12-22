import test from 'node:test';
import assert from 'node:assert/strict';
import { createPaymentIntent } from '../src/payment-intent.mjs';
const id = '00000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' };
test('intent derives buyer and order from trusted arguments', async () => {
  const create = createPaymentIntent({
    query: async (sql, args) => {
      assert.deepEqual(args.slice(0, 2), [id, id]);
      return { rows: [{ id }] };
    },
  });
  assert.equal((await create(ctx, id)).id, id);
});
test('foreign order hidden', async () =>
  assert.rejects(
    createPaymentIntent({
      query: async () => {
        throw Object.assign(new Error(), { code: 'P0002' });
      },
    })(ctx, id),
    { status: 404 },
  ));
test('expired order conflict', async () =>
  assert.rejects(
    createPaymentIntent({
      query: async () => {
        throw Object.assign(new Error(), { code: '40001' });
      },
    })(ctx, id),
    { status: 409 },
  ));
