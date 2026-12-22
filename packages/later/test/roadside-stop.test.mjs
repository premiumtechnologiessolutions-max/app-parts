import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoadsideStop } from '../src/roadside-stop.mjs';
const id = '50000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' },
  input = { assignmentId: id, version: 8, reason: 'Unexpected safety concern' };
test('binds authenticated actor and reason', async () => {
  const stop = createRoadsideStop({
    query: async (sql, args) => {
      assert.deepEqual(args.slice(0, 4), [id, id, 8, input.reason]);
      return { rows: [{ version: 9 }] };
    },
  });
  assert.deepEqual(await stop(ctx, input), { executionState: 'stopped', version: 9 });
});
test('rejects empty reason', async () =>
  assert.rejects(createRoadsideStop({ query: async () => assert.fail() })(ctx, { ...input, reason: ' ' })));
test('maps stale version to conflict', async () =>
  assert.rejects(
    createRoadsideStop({
      query: async () => {
        throw Object.assign(Error(), { code: '40001' });
      },
    })(ctx, input),
    e => e.status === 409,
  ));
