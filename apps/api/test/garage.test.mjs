import test from 'node:test';
import assert from 'node:assert/strict';
import { createGarageService } from '../src/garage-service.mjs';
import { createGarageRepository } from '../src/garage-repository.mjs';
const id = '00000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' };
test('register derives owner from context', async () => {
  const s = createGarageService({
    insertOwned: async r => {
      assert.equal(r.ownerId, id);
      assert.equal(r.nickname, 'Car');
      return { id: r.id };
    },
  });
  assert.ok((await s.register(ctx, { variantId: id, nickname: ' Car ' })).id);
});
test('reject supplied owner and malformed variant', async () => {
  const s = createGarageService({});
  await assert.rejects(s.register(ctx, { variantId: id, ownerId: id }), { status: 400 });
  await assert.rejects(s.register(ctx, { variantId: 'bad' }), { status: 400 });
});
test('unknown variant rejected', async () =>
  assert.rejects(createGarageService({ insertOwned: async () => null }).register(ctx, { variantId: id }), {
    status: 422,
  }));
test('list requires active identity', async () =>
  assert.rejects(createGarageService({}).list(null), { status: 401 }));
test('list SQL owner scoped', async () => {
  const r = createGarageRepository({
    query: async (sql, args) => {
      assert.match(sql, /owner_id=\$1/);
      assert.deepEqual(args, [id]);
      return { rows: [] };
    },
  });
  assert.deepEqual(await r.listOwned(id), []);
});
