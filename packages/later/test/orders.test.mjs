import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceOrder } from '../src/orders.mjs';
test('advance version immutably', () => {
  const o = { state: 'paid', version: 1 };
  assert.deepEqual(advanceOrder(o, 'processing', 1), { state: 'processing', version: 2 });
  assert.equal(o.state, 'paid');
});
test('reject stale version', () =>
  assert.throws(() => advanceOrder({ state: 'paid', version: 2 }, 'processing', 1)));
test('reject skipping payment', () =>
  assert.throws(() => advanceOrder({ state: 'pending_payment', version: 0 }, 'shipped', 0)));
test('terminal order cannot reopen', () =>
  assert.throws(() => advanceOrder({ state: 'refunded', version: 3 }, 'paid', 3)));
