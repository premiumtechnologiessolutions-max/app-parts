import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoadsideExecution } from '../src/roadside-execution.mjs';
const id = '50000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' },
  input = { assignmentId: id, quoteId: id, version: 7 };
test('binds actor and approved quote', async () => {
  const start = createRoadsideExecution({
    query: async (sql, args) => {
      assert.deepEqual(args.slice(0, 4), [id, id, id, 7]);
      return { rows: [{ version: 8 }] };
    },
  });
  assert.deepEqual(await start(ctx, input), { executionState: 'started', version: 8 });
});
test('rejects injected scope', async () =>
  assert.rejects(
    createRoadsideExecution({ query: async () => assert.fail() })(ctx, { ...input, scope: 'extra' }),
  ));
test('maps duplicate execution to conflict', async () =>
  assert.rejects(
    createRoadsideExecution({
      query: async () => {
        throw Object.assign(Error(), { code: '23505' });
      },
    })(ctx, input),
    e => e.status === 409,
  ));
