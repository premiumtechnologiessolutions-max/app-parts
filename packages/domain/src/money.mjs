const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
/** What a supplier types for a price in dollars, as whole cents. Null when it is not a clear amount.
 * @param {unknown} input @returns {number|null}
 */
export function parseDollars(input) {
  if (typeof input !== 'string' || input.length > 20) return null;
  const plain = input
    .replace(/[٠-٩]/g, d => String(arabicDigits.indexOf(d)))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',')
    .replace(/[\s$]/g, '')
    .replace(/,(?=\d{3}(?:\D|$))/g, '') // 1,200 is twelve hundred
    .replace(',', '.'); // 35,5 is thirty-five and a half
  const m = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(plain);
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null;
}
/** A whole number of pieces, in Latin or Arabic digits.
 * @param {unknown} input @returns {number|null}
 */
export function parseCount(input) {
  if (typeof input !== 'string') return null;
  const plain = input.trim().replace(/[٠-٩]/g, d => String(arabicDigits.indexOf(d)));
  return /^\d{1,4}$/.test(plain) ? Number(plain) : null;
}
