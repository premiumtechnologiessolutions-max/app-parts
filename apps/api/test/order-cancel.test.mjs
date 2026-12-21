import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrderCancel } from '../src/order-cancel.mjs';
const id = '00000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' };
test('cancellation binds buyer and order', async () => {
  const cancel = createOrderCancel({
    query: async (sql, args) => {
      assert.deepEqual(args.slice(0, 2), [id, id]);
      return { rows: [{ changed: true }] };
    },
  });
  assert.equal((await cancel(ctx, id)).state, 'cancelled');
});
test('repeat cancellation reports unchanged', async () =>
  assert.equal(
    (await createOrderCancel({ query: async () => ({ rows: [{ changed: false }] }) })(ctx, id)).changed,
    false,
  ));
test('paid order conflict', async () =>
  assert.rejects(
    createOrderCancel({
      query: async () => {
        throw Object.assign(new Error(), { code: '40001' });
      },
    })(ctx, id),
    { status: 409 },
  ));
test('foreign order hidden', async () =>
  assert.rejects(
    createOrderCancel({
      query: async () => {
        throw Object.assign(new Error(), { code: 'P0002' });
      },
    })(ctx, id),
    { status: 404 },
  ));
