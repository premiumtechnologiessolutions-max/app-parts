import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeChangeOrders } from '../src/change-order.mjs';
const primary = { currency: 'USD', totalMinor: '12000' },
  change = {
    id: 'a',
    currency: 'USD',
    decision: 'approved',
    lines: [{ kind: 'labor', description: 'Extra work', quantity: 1, unitMinor: '2500' }],
  };
test('adds approved changes only', () =>
  assert.equal(
    summarizeChangeOrders(primary, [
      change,
      { ...change, id: 'b', decision: 'pending' },
      { ...change, id: 'c', decision: 'declined' },
    ]).authorizedMinor,
    '14500',
  ));
test('rejects duplicate change IDs', () =>
  assert.throws(() => summarizeChangeOrders(primary, [change, change])));
test('rejects mixed currencies', () =>
  assert.throws(() => summarizeChangeOrders(primary, [{ ...change, currency: 'LBP' }])));
test('rejects overflow', () =>
  assert.throws(
    () => summarizeChangeOrders({ ...primary, totalMinor: '9223372036854775807' }, [change]),
    RangeError,
  ));
