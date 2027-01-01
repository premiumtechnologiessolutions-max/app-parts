import { normalizeLebanesePhone } from './phone.mjs';
// Only catalogue-like references belong in the supplier queue. Empty means
// the driver accepts replies for the category. Null means invalid or private.
/** @param {unknown} value */
export function requestReference(value) {
  if (typeof value !== 'string' || value.length > 48 || !/^[A-Za-z0-9 .\-/]*$/.test(value)) return null;
  if (!value.trim()) return '';
  const ref = value.replace(/[ .\-/]/g, '').toUpperCase();
  if (
    normalizeLebanesePhone(ref) ||
    !/^[A-Z0-9]{3,32}$/.test(ref) ||
    /^\d{7,8}$|^(?:00)?961\d{7,8}$|^[A-HJ-NPR-Z0-9]{17}$/.test(ref)
  )
    return null;
  return ref;
}
