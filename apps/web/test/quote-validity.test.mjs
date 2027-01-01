import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLimit, quoteExpired, quoteFromFields, isQuoteDate } from '../public/js/insurance-data.js';
const fields = {
  premium: '١٢٥٫٧٥',
  deductible: '0',
  limit: '١٬٠٠٠٬٠٠٠',
  validUntil: '2027-01-01',
  exclusions: ' glass ',
};
test('a personal quote keeps cents, grouped limits, zero and unknown terms distinct', () => {
  const { record } = quoteFromFields(fields);
  assert.equal(record.premium, 12575);
  assert.equal(record.deductible, 0);
  assert.equal(record.limit, 100000000);
  assert.equal(record.exclusions, 'glass');
  const empty = quoteFromFields({ ...fields, validUntil: '', deductible: '', limit: '' }).record;
  assert.equal(empty.deductible, null);
  assert.equal(empty.limit, null);
  assert.equal(empty.validUntil, undefined);
  assert.equal(parseLimit('750,000.01'), 75000001);
});
test('validity runs through local end of day, including summer time', () => {
  const { record } = quoteFromFields(fields);
  const expired = (q, instant) => quoteExpired(q, 'Asia/Beirut', new Date(instant));
  assert.equal(expired(record, '2027-01-01T21:59:59Z'), false);
  assert.equal(expired(record, '2027-01-01T22:00:00Z'), true);
  const summer = { ...record, validUntil: '2027-07-01' };
  assert.equal(expired(summer, '2027-07-01T20:59:59Z'), false);
  assert.equal(expired(summer, '2027-07-01T21:00:00Z'), true);
  assert.equal(expired({ ...record, validUntil: undefined }, '2027-07-02T00:00:00Z'), false);
  assert.equal(isQuoteDate('2028-02-29'), true);
});
test('malformed dates and ambiguous amounts cannot be saved as quotes', () => {
  for (const [field, values] of Object.entries({
    premium: ['-5', '0', '1e4', '999999.01', '14,5', '1.234'],
    deductible: ['-2', '1000000', '10,0'],
    limit: ['0', '1,23,000', '1000000000', '999,000,000,000'],
    validUntil: ['2027-02-29', '2028-04-31', 'not-a-date', '2027-00-09', '0000-01-01'],
    exclusions: ['a'.repeat(201)],
  }))
    for (const value of values)
      assert.deepEqual(quoteFromFields({ ...fields, [field]: value }), { error: field });
});
