import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoadsideRequest } from '../src/roadside-request.mjs';
const ctx = { accountId: '50000000-0000-0000-0000-000000000001', status: 'active' };
const input = {
  requestKey: '50000000-0000-0000-0000-000000000002',
  category: 'battery',
  description: 'Car will not start',
  latitude: 33.9,
  longitude: 35.5,
  locationConsent: true,
};
test('requires explicit location consent', async () =>
  assert.rejects(
    createRoadsideRequest({ query: async () => assert.fail() })(ctx, { ...input, locationConsent: false }),
  ));
test('uses authenticated customer identity', async () => {
  const create = createRoadsideRequest({
    query: async (sql, args) => {
      assert.equal(args[1], ctx.accountId);
      return { rows: [{ id: args[0], state: 'requested' }] };
    },
  });
  assert.equal((await create(ctx, input)).state, 'requested');
});
test('rejects invalid coordinates', async () =>
  assert.rejects(
    createRoadsideRequest({ query: async () => assert.fail() })(ctx, { ...input, latitude: 91 }),
  ));
