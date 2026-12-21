import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoadsideAssignment } from '../src/roadside-assignment.mjs';
const id = '50000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' },
  input = { requestId: id, organizationId: id, technicianId: id, version: 0 };
test('assignment uses authenticated actor', async () => {
  const assign = createRoadsideAssignment({
    query: async (sql, args) => {
      assert.equal(args[3], id);
      return { rows: [{ id: args[5] }] };
    },
  });
  assert.equal((await assign(ctx, input)).state, 'assigned');
});
test('rejects injected actor', async () =>
  assert.rejects(
    createRoadsideAssignment({ query: async () => assert.fail() })(ctx, { ...input, actorId: id }),
  ));
test('concurrent assignment conflict mapped', async () =>
  assert.rejects(
    createRoadsideAssignment({
      query: async () => {
        throw Object.assign(Error(), { code: '23505' });
      },
    })(ctx, input),
    e => e.status === 409,
  ));
