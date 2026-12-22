import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoadsideQuoteDecision } from '../src/roadside-quote-decision.mjs';
const id = '50000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' },
  input = { quoteId: id, version: 6, decision: 'approved', currency: 'USD', totalMinor: '12000' };
test('binds customer and exact price', async () => {
  const decide = createRoadsideQuoteDecision({
    query: async (sql, args) => {
      assert.deepEqual(args.slice(0, 6), [id, id, 6, 'approved', 'USD', '12000']);
      return { rows: [{ decision: 'approved' }] };
    },
  });
  assert.equal((await decide(ctx, input)).decision, 'approved');
});
test('rejects fractional money', async () =>
  assert.rejects(
    createRoadsideQuoteDecision({ query: async () => assert.fail() })(ctx, { ...input, totalMinor: '12.5' }),
  ));
test('rejects injected customer', async () =>
  assert.rejects(
    createRoadsideQuoteDecision({ query: async () => assert.fail() })(ctx, { ...input, customerId: id }),
  ));
test('maps stale price conflict', async () =>
  assert.rejects(
    createRoadsideQuoteDecision({
      query: async () => {
        throw Object.assign(Error(), { code: '40001' });
      },
    })(ctx, input),
    e => e.status === 409,
  ));
