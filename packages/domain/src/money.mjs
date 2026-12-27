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

/** Exact decimal rendering for USD cents, including bigint values received from PostgreSQL.
 * @param {number|string|bigint} minor
 * @param {{fixed?:boolean,group?:boolean}} options
 */
export function usdText(minor, { fixed = false, group = false } = {}) {
  if (
    typeof minor === 'number'
      ? !Number.isSafeInteger(minor)
      : typeof minor !== 'bigint' && (typeof minor !== 'string' || !/^[-]?\d{1,24}$/.test(minor))
  )
    throw new RangeError('Invalid minor amount');
  const value = BigInt(minor),
    n = value < 0n ? -value : value,
    whole = n / 100n,
    fraction = n % 100n;
  return (
    (value < 0n ? '-' : '') +
    (group ? whole.toLocaleString('en-US') : String(whole)) +
    (fixed || fraction !== 0n ? '.' + String(fraction).padStart(2, '0') : '')
  );
}
