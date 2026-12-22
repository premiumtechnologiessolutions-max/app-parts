import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoadsideTravel } from '../src/roadside-travel.mjs';
const id = '50000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' },
  input = { assignmentId: id, version: 2, next: 'en_route' };
test('uses authenticated actor and expected version', async () => {
  const advance = createRoadsideTravel({
    query: async (sql, args) => {
      assert.deepEqual(args.slice(0, 4), [id, id, 2, 'en_route']);
      return { rows: [{ version: 3 }] };
    },
  });
  assert.deepEqual(await advance(ctx, input), { state: 'en_route', version: 3 });
});
test('rejects completion through travel boundary', async () =>
  assert.rejects(
    createRoadsideTravel({ query: async () => assert.fail() })(ctx, { ...input, next: 'completed' }),
  ));
test('maps stale transition to conflict', async () =>
  assert.rejects(
    createRoadsideTravel({
      query: async () => {
        throw Object.assign(Error(), { code: '40001' });
      },
    })(ctx, input),
    e => e.status === 409,
  ));
