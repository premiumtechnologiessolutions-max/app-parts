import test from 'node:test';
import assert from 'node:assert/strict';
import { reserve, release, consume } from '../src/inventory.mjs';
test('reserve last stock without mutating input', () => {
  const s = { onHand: 2, reserved: 1 };
  assert.deepEqual(reserve(s, 1), { onHand: 2, reserved: 2 });
  assert.equal(s.reserved, 1);
});
test('reject overselling', () => assert.throws(() => reserve({ onHand: 2, reserved: 2 }, 1)));
test('release restores availability', () =>
  assert.deepEqual(release({ onHand: 3, reserved: 2 }, 1), { onHand: 3, reserved: 1 }));
test('consume reduces both quantities', () =>
  assert.deepEqual(consume({ onHand: 3, reserved: 2 }, 2), { onHand: 1, reserved: 0 }));
test('reject invalid quantities and state', () => {
  for (const n of [0, -1, 1.5, NaN, Infinity]) assert.throws(() => reserve({ onHand: 3, reserved: 0 }, n));
  assert.throws(() => reserve({ onHand: 1, reserved: 2 }, 1));
});
test('cannot release or consume unreserved stock', () => {
  for (const f of [release, consume]) assert.throws(() => f({ onHand: 3, reserved: 0 }, 1));
});
