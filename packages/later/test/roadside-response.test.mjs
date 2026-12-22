import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoadsideResponse } from '../src/roadside-response.mjs';
const id = '50000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' },
  input = { assignmentId: id, version: 1, accept: false };
test('decline uses authenticated technician', async () => {
  const respond = createRoadsideResponse({
    query: async (sql, args) => {
      assert.deepEqual(args, [id, id, 1, false]);
      return { rows: [{ outcome: 'declined' }] };
    },
  });
  assert.equal((await respond(ctx, input)).outcome, 'declined');
});
test('rejects nonboolean response', async () =>
  assert.rejects(
    createRoadsideResponse({ query: async () => assert.fail() })(ctx, { ...input, accept: 'false' }),
  ));
test('maps stale assignment to conflict', async () =>
  assert.rejects(
    createRoadsideResponse({
      query: async () => {
        throw Object.assign(Error(), { code: '40001' });
      },
    })(ctx, input),
    e => e.status === 409,
  ));
