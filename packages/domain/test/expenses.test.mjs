import test from 'node:test';
import assert from 'node:assert/strict';
import { parseExpense, expenseValue, expenseCsv, totals, validExpense } from '../src/expenses.mjs';
import { staleReading, dueState, addDays } from '../src/car-book.mjs';
test('preserve the original currency, Arabic digits and minor units', () => {
  assert.equal(parseExpense('١٢٠٠٠٠٠', 'LBP'), 1200000);
  assert.equal(parseExpense('٤٥٫٠٩', 'USD'), 4509);
  assert.equal(parseExpense('2.3', 'USD'), 230);
  for (const s of ['1.1', '1,000', '0', '+100', '1e3', '9999999999999', '-1', true, null])
    assert.equal(parseExpense(s, 'LBP'), null);
  for (const s of ['0.001', '-4', '2,50', '0.00', '10000000000']) assert.equal(parseExpense(s, 'USD'), null);
  assert.equal(parseExpense('2', 'EUR'), null);
  assert.equal(expenseValue('230', 'USD', false), '2.30');
  assert.equal(expenseValue('1200000', 'LBP', false), '1200000');
});
test('no invented conversions, exact sums even beyond Number precision', () => {
  const rows = ['9007199254740991', '4'].map(amount => ({ amount, currency: 'LBP' }));
  assert.deepEqual(totals([...rows, { amount: '105', currency: 'USD' }]), {
    USD: 105n,
    LBP: 9007199254740995n,
  });
  assert.equal(
    expenseCsv([
      {
        month: '2026-03',
        source: 'expense',
        category: 'parking',
        currency: 'USD',
        amount: '5',
        note: 'private',
      },
    ]),
    'month,source,category,currency,amount\r\n2026-03,expense,parking,USD,0.05\r\n',
  );
});
test('only paid expenses in a known category and real day', () => {
  const day = '2026-04-15',
    payment = { amount: '20', currency: 'USD', on: day, category: 'parking' };
  assert.ok(validExpense(payment, day));
  for (const patch of [
    { category: 'unsupported' },
    { on: '2026-02-29' },
    { on: '2026-04-16' },
    { owner: 'other' },
  ])
    assert.ok(!validExpense({ ...payment, ...patch }, day));
});
test('a stale pace cannot invent overdue mileage or remove a known deadline', () => {
  const day = '2026-04-15',
    old = { km: 80000, perDay: 150, readOn: addDays(day, -61) };
  assert.ok(!staleReading({ ...old, readOn: addDays(day, -60) }, day));
  const reminder = { dueKm: 85000, dueOn: addDays(day, 8), everyKm: 5000 };
  assert.equal(dueState(reminder, old, day).kmLeft, null);
  assert.equal(dueState(reminder, old, day).state, 'soon');
  assert.equal(dueState(reminder, old, day).on, reminder.dueOn);
  assert.equal(dueState(reminder, { ...old, km: 86000 }, day).state, 'late');
});
