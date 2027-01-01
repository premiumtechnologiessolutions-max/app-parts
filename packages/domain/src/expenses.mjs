import { isDay } from './car-book.mjs';
export const expenseKinds = [
  'fuel',
  'parking',
  'fees',
  'insurance',
  'parts',
  'maintenance',
  'repair',
  'wash',
  'tyres',
  'other',
];
// Currency is explicit. Reject grouping and ambiguous separators, including pasted converted prices.
/** @param {unknown} amount @param {unknown} currency */
export function parseExpense(amount, currency) {
  if (typeof amount !== 'string' || amount.length > 20 || (currency !== 'USD' && currency !== 'LBP'))
    return null;
  const s = amount
    .trim()
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632))
    .replace('٫', '.');
  if (!(currency === 'LBP' ? /^\d{1,12}$/ : /^\d{1,10}(?:\.\d{1,2})?$/).test(s)) return null;
  const [whole, fraction = ''] = s.split('.');
  const n = currency === 'LBP' ? Number(whole) : Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return n > 0 ? n : null;
}
/** @param {unknown} v @param {string} today */
export function validExpense(v, today) {
  return (
    v &&
    typeof v === 'object' &&
    !Array.isArray(v) &&
    Object.keys(v).every(k => ['id', 'amount', 'category', 'currency', 'on'].includes(k)) &&
    'category' in v &&
    typeof v.category === 'string' &&
    expenseKinds.includes(v.category) &&
    'on' in v &&
    'amount' in v &&
    'currency' in v &&
    isDay(v.on) &&
    v.on >= '1900-01-01' &&
    v.on <= today &&
    parseExpense(v.amount, v.currency) !== null
  );
}
/** @param {string|number|bigint} amount @param {'USD'|'LBP'} currency @param {boolean} [group] */
export function expenseValue(amount, currency, group = true) {
  const n = BigInt(amount),
    major = currency === 'USD' ? n / 100n : n;
  return (
    (group ? major.toLocaleString('en-US') : String(major)) +
    (currency === 'USD' ? '.' + String(n % 100n).padStart(2, '0') : '')
  );
}
/** @typedef {{currency:'USD'|'LBP',amount:string|number|bigint}} Expense
 * @param {Expense[]} rows */
export function totals(rows) {
  const sums = { USD: 0n, LBP: 0n };
  for (const row of rows) sums[row.currency] += BigInt(row.amount);
  return sums;
}
// Only fixed category codes and numeric values, never notes or identifiers.
/** @param {Array<Expense & {month:string,source:string,category:string}>} rows */
export function expenseCsv(rows) {
  return (
    [
      'month,source,category,currency,amount',
      ...rows.map(r =>
        [r.month, r.source, r.category, r.currency, expenseValue(r.amount, r.currency, false)].join(','),
      ),
    ].join('\r\n') + '\r\n'
  );
}
