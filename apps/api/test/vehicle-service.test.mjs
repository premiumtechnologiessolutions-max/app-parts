import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleService } from '../src/vehicle-service.mjs';
import { createVehicleRepository } from '../src/vehicle-repository.mjs';
const id = '00000000-0000-0000-0000-000000000001',
  ctx = { accountId: 'a', status: 'active' };
const row = { id, ownerId: 'a', variantId: 'v', nickname: 'Car' };
test('returns scoped vehicle without owner field', async () =>
  assert.deepEqual(await createVehicleService({ findOwned: async () => row }).get(ctx, id), {
    id,
    variantId: 'v',
    nickname: 'Car',
  }));
test('rejects cross-owner repository result', async () =>
  assert.rejects(createVehicleService({ findOwned: async () => ({ ...row, ownerId: 'b' }) }).get(ctx, id), {
    status: 404,
  }));
test('rejects unauthenticated and invalid identifiers before lookup', async () => {
  const s = createVehicleService({
    findOwned: async () => {
      throw Error('unexpected lookup');
    },
  });
  await assert.rejects(s.get(null, id), { status: 401 });
  await assert.rejects(s.get(ctx, 'bad'), { status: 400 });
});
test('repository uses bound parameters and owner scope', async () => {
  const r = createVehicleRepository({
    query: async (sql, params) => {
      assert.match(sql, /owner_id = \$2/);
      assert.deepEqual(params, [id, 'a']);
      return { rows: [row] };
    },
  });
  assert.equal(await r.findOwned(id, 'a'), row);
});
