const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
/** @param {string} s */
const latin = s => s.replace(/[٠-٩]/g, d => String(arabicDigits.indexOf(d)));
// Lebanese numbers only: 03 and 7x/81 mobiles, plus area-code landlines. Returns E.164 or null.
/** @param {unknown} input */
export function normalizeLebanesePhone(input) {
  if (typeof input !== 'string' || input.length > 32) return null;
  let digits = latin(input);
  if (/[^\d\s()+./-]/.test(digits)) return null;
  const raw = digits.replace(/\D/g, '');
  digits = raw.replace(/^00/, '').replace(/^961/, '').replace(/^0/, '');
  // Seven digits starting with 7 and no prefix is a mobile missing a digit, not a southern landline.
  if (digits === raw && /^7\d{6}$/.test(digits)) return null;
  return /^(?:3\d{6}|(?:70|71|76|78|79|81)\d{6}|[14-9]\d{6})$/.test(digits) ? '+961' + digits : null;
}

/** Only a mobile can receive a code or be on WhatsApp. Takes a number that is already normalised.
 * @param {string} phone */
export const isMobile = phone => /^\+961(?:3|70|71|76|78|79|81)\d{6}$/.test(phone);
/** The way people here say a number: 70 123 456, 03 123 456, 01 234 567. Its spaces never break across two lines.
 * @param {string} phone */
export function spokenPhone(phone) {
  const local = phone.replace(/^\+961/, '').replace(/^(?=\d{7}$)/, '0');
  return local.replace(/^(\d\d)(\d{3})(\d{3})$/, '$1\u00a0$2\u00a0$3');
}
/** The six digits of a code, however they were typed or pasted. Null when they are not six digits.
 * @param {unknown} input */
export function readCode(input) {
  if (typeof input !== 'string' || input.length > 24) return null;
  const code = latin(input).replace(/[\s-]/g, '');
  return /^\d{6}$/.test(code) ? code : null;
}
