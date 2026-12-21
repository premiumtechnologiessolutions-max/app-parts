import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCapture, matchCapture } from '../src/payment-provider.mjs';
const e = {
  type: 'capture.succeeded',
  provider: 'fixture',
  eventId: 'evt',
  reference: 'ref',
  currency: 'USD',
  amountMinor: '1200',
};
test('exact capture match', () =>
  assert.equal(
    matchCapture({ provider: 'fixture', providerReference: 'ref', currency: 'USD', amountMinor: '1200' }, e),
    true,
  ));
test('wrong currency rejected by match', () =>
  assert.equal(
    matchCapture({ provider: 'fixture', providerReference: 'ref', currency: 'EUR', amountMinor: '1200' }, e),
    false,
  ));
test('numeric and overflow amounts rejected', () => {
  assert.throws(() => validateCapture({ ...e, amountMinor: 1200 }));
  assert.throws(() => validateCapture({ ...e, amountMinor: '9223372036854775808' }));
});
test('unknown event type rejected', () => assert.throws(() => validateCapture({ ...e, type: 'refund' })));
