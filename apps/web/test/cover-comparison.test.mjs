import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tierChange, example } from '../public/js/insurance-data.js';
test('comparison uses published whole USD amounts and matching limits only', () => {
  const source = example('medgulf', 'm', 'sedan', Date.parse('2026-12-27'));
  assert.deepEqual(tierChange(source, 0), { premium: 0, limit: 0 });
  assert.deepEqual(tierChange(source, 1), { premium: 10, limit: 250000 });
  assert.deepEqual(tierChange(source, 2), { premium: 20, limit: 500000 });
  for (const index of [-1, 0.5, 3, NaN, '1']) assert.throws(() => tierChange(source, index), RangeError);
  for (const amounts of [
    [55, 60],
    [55, 55.5, 70],
    [50, 20, 75],
    [30, -2, 10],
  ])
    assert.throws(() => tierChange({ ...source, amounts }, 1), RangeError);
});
test('eligibility and the review window gate both displays', () => {
  for (const [provider, cover, body, date] of [
    ['adir', 'm', 'sedan', '2026-12-27'],
    ['medgulf', 'm', 'pickup', '2026-12-27'],
    ['medgulf', 'a', 'sedan', '2026-12-27'],
    ['medgulf', 'm', 'sedan', '2027-03-26'],
  ])
    assert.equal(example(provider, cover, body, Date.parse(date)), null);
});
