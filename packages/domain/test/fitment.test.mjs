import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveFitment } from '../src/fitment.mjs';
const e = {
  partId: 'p',
  variantId: 'v',
  active: true,
  reviewed: true,
  source: 'catalog',
  revision: '1',
  status: 'verified',
};
test('verified evidence', () => assert.equal(resolveFitment('p', 'v', [e]).status, 'verified'));
test('unknown without evidence', () => assert.equal(resolveFitment('p', 'v', []).status, 'unknown'));
test('conflict requires review', () =>
  assert.deepEqual(
    [
      resolveFitment('p', 'v', [e, { ...e, status: 'incompatible' }]).status,
      resolveFitment('p', 'v', [e, { ...e, status: 'incompatible' }]).requiresReview,
    ],
    ['unknown', true],
  ));
test('ignore other variants and parts', () =>
  assert.equal(
    resolveFitment('p', 'v', [
      { ...e, variantId: 'other' },
      { ...e, partId: 'other' },
    ]).status,
    'unknown',
  ));
test('ignore unreviewed or inactive evidence', () =>
  assert.equal(
    resolveFitment('p', 'v', [
      { ...e, reviewed: false },
      { ...e, active: false },
    ]).status,
    'unknown',
  ));
test('incompatible evidence', () =>
  assert.equal(resolveFitment('p', 'v', [{ ...e, status: 'incompatible' }]).status, 'incompatible'));
test('reject missing identifiers', () => assert.throws(() => resolveFitment('', 'v', [])));
test('ignore missing provenance', () =>
  assert.equal(resolveFitment('p', 'v', [{ ...e, source: '' }]).status, 'unknown'));
