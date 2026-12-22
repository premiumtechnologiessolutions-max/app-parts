import test from 'node:test';
import assert from 'node:assert/strict';
import { createCheckoutService } from '../src/checkout-service.mjs';
const id = '00000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' },
  input = { requestId: id, offerId: id, quantity: 2, version: 0 };
test('checkout binds actor and expected version', async () => {
  const checkout = createCheckoutService({
    query: async (sql, args) => {
      assert.deepEqual(args.slice(0, 5), [id, id, id, 2, 0]);
      return { rows: [{ id }] };
    },
  });
  assert.equal((await checkout(ctx, input)).id, id);
});
test('client price rejected', async () =>
  assert.rejects(createCheckoutService({})(ctx, { ...input, unitMinor: 1 }), { status: 400 }));
test('stock or version conflict', async () =>
  assert.rejects(
    createCheckoutService({
      query: async () => {
        throw Object.assign(new Error(), { code: '40001' });
      },
    })(ctx, input),
    { status: 409 },
  ));
