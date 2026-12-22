import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateServiceQuote } from '../src/service-quote.mjs';
const line = { kind: 'part', description: 'Fixture part', quantity: 2, unitMinor: '1250' };
test('calculates exact minor units', () =>
  assert.equal(
    calculateServiceQuote('USD', [line, { ...line, kind: 'labor', quantity: 1, unitMinor: '2000' }])
      .totalMinor,
    '4500',
  ));
test('rejects fractional quantities', () =>
  assert.throws(() => calculateServiceQuote('USD', [{ ...line, quantity: 1.5 }])));
test('rejects negative price', () =>
  assert.throws(() => calculateServiceQuote('USD', [{ ...line, unitMinor: '-1' }])));
test('rejects overflow', () =>
  assert.throws(
    () => calculateServiceQuote('USD', [{ ...line, unitMinor: '9223372036854775807' }]),
    RangeError,
  ));
test('rejects unsupported currency', () => assert.throws(() => calculateServiceQuote('EUR', [line])));
