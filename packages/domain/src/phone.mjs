const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
// Lebanese numbers only: 03 and 7x/81 mobiles, plus area-code landlines. Returns E.164 or null.
export function normalizeLebanesePhone(input) {
  if (typeof input !== 'string' || input.length > 32) return null;
  let digits = input.replace(/[٠-٩]/g, d => arabicDigits.indexOf(d));
  if (/[^\d\s()+./-]/.test(digits)) return null;
  const raw = digits.replace(/\D/g, '');
  digits = raw.replace(/^00/, '').replace(/^961/, '').replace(/^0/, '');
  // Seven digits starting with 7 and no prefix is a mobile missing a digit, not a southern landline.
  if (digits === raw && /^7\d{6}$/.test(digits)) return null;
  return /^(?:3\d{6}|(?:70|71|76|78|79|81)\d{6}|[14-9]\d{6})$/.test(digits) ? '+961' + digits : null;
}
