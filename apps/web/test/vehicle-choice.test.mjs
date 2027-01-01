import test from 'node:test';
import assert from 'node:assert/strict';
import { yearAnswers } from '../public/js/car-answers.js';
import { normalizeReference } from '../../api/src/part-requests.mjs';

test('matching by engine alone is ambiguous across types and trims', () => {
  const cars = ['A', 'B'].map(id => ({ id, engine: 'EX', year: 1984, profile: { chassis: id } }));
  assert.equal(yearAnswers(cars, new URLSearchParams('engine=EX')).car, undefined);
  assert.equal(yearAnswers(cars, new URLSearchParams('variant=B')).car.id, 'B');
  assert.equal(yearAnswers([cars[0]], new URLSearchParams()).car, undefined);
});
test('shared request references strip separators and reject common personal identifiers', () => {
  assert.equal(normalizeReference(' ab-1234 '), 'AB1234');
  for (const ref of [
    '+961 01 000 000',
    '96171000000',
    '00961 71 123 456',
    '00961 03 123 456',
    '12345678',
    '1HGCM82633A000000',
    'user@example.org',
    'abc<script>',
    'AB'.repeat(25),
  ])
    assert.throws(() => normalizeReference(ref), { status: 422 });
});
