import test from 'node:test';
import assert from 'node:assert/strict';
import { createOfferRevision } from '../src/offer-revision.mjs';
const id = '00000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' },
  input = { version: 0, unitMinor: 500, stock: 3 };
test('revision binds actor and version', async () => {
  const revise = createOfferRevision({
    query: async (sql, args) => {
      assert.deepEqual(args, [id, id, id, 0, 500, 3]);
      return { rows: [{ version: 1 }] };
    },
  });
  assert.equal((await revise(ctx, id, id, input)).version, 1);
});
test('reject invalid stock', async () =>
  assert.rejects(createOfferRevision({})(ctx, id, id, { ...input, stock: -1 }), { status: 400 }));
test('stale revision mapped to conflict', async () =>
  assert.rejects(
    createOfferRevision({
      query: async () => {
        throw Object.assign(new Error(), { code: '40001' });
      },
    })(ctx, id, id, input),
    { status: 409 },
  ));
