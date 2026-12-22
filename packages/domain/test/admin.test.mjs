import test from 'node:test';
import assert from 'node:assert/strict';
import { checkReview, checkSupplier, patience } from '../src/admin.mjs';

test('a decision about fit needs a verdict and a source', () => {
  assert.deepEqual(checkReview({ status: 'verified', source: '  Bosch  2024 p. 112 ' }), {
    value: { status: 'verified', source: 'Bosch 2024 p. 112' },
    errors: {},
  });
  assert.deepEqual(checkReview({ status: 'maybe', source: 'ok' }).errors, {
    status: 'INVALID_VERDICT',
    source: 'INVALID_SOURCE',
  });
});
test('a shop needs a name; its phone may wait but may not be wrong', () => {
  assert.deepEqual(checkSupplier({ shopName: 'محل', phone: '' }), {
    value: { shopName: 'محل', phone: undefined },
    errors: {},
  });
  assert.equal(checkSupplier({ shopName: 'محل', phone: '٧٠ ١٢٣ ٤٥٦' }).value.phone, '+96170123456');
  assert.deepEqual(Object.keys(checkSupplier({ shopName: 'x', phone: '12' }).errors), ['shopName', 'phone']);
});
test('every open step has a limit', () =>
  assert.deepEqual(Object.keys(patience), ['placed', 'confirmed', 'agreed', 'shipped']));
