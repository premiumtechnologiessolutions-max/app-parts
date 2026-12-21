import test from 'node:test';
import assert from 'node:assert/strict';
import { validateJournal } from '../src/ledger.mjs';
const lines = [
  { accountId: 'cash', amount: 100n, currency: 'USD' },
  { accountId: 'payable', amount: -100n, currency: 'USD' },
];
test('balanced journal', () => assert.equal(validateJournal('USD', lines), true));
test('reject imbalance', () =>
  assert.throws(() => validateJournal('USD', [lines[0], { ...lines[1], amount: -99n }])));
test('reject mixed currency', () =>
  assert.throws(() => validateJournal('USD', [lines[0], { ...lines[1], currency: 'LBP' }])));
test('reject floating point amounts', () =>
  assert.throws(() => validateJournal('USD', [{ ...lines[0], amount: 100 }, lines[1]])));
test('reject empty journal', () => assert.throws(() => validateJournal('USD', [])));
