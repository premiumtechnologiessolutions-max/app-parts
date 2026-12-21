import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoadsideChangeDecision } from '../src/roadside-change-decision.mjs';
const id = '50000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' },
  input = { changeId: id, version: 9, decision: 'approved', currency: 'USD', totalMinor: '2500' };
test('binds actor and exact amount', async () => {
  const decide = createRoadsideChangeDecision({
    query: async (sql, args) => {
      assert.deepEqual(args.slice(0, 6), [id, id, 9, 'approved', 'USD', '2500']);
      return { rows: [{ decision: 'approved' }] };
    },
  });
  assert.equal((await decide(ctx, input)).decision, 'approved');
});
test('rejects fractional amount', async () =>
  assert.rejects(
    createRoadsideChangeDecision({ query: async () => assert.fail() })(ctx, { ...input, totalMinor: '2.5' }),
  ));
test('rejects injected customer', async () =>
  assert.rejects(
    createRoadsideChangeDecision({ query: async () => assert.fail() })(ctx, { ...input, customerId: id }),
  ));
test('maps conflicting decision', async () =>
  assert.rejects(
    createRoadsideChangeDecision({
      query: async () => {
        throw Object.assign(Error(), { code: '40001' });
      },
    })(ctx, input),
    e => e.status === 409,
  ));
