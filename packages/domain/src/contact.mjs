import { normalizeLebanesePhone } from './phone.mjs';

// The delivery form, checked the same way in the browser and on the server.
// apps/web/public/js/domain holds an identical copy: run `npm run share` after a change.
export const governorates = Object.freeze([
  'beirut',
  'mount_lebanon',
  'keserwan_jbeil',
  'north',
  'akkar',
  'bekaa',
  'baalbek_hermel',
  'south',
  'nabatieh',
]);
/** @param {unknown} v @param {number} min @param {number} max */
const text = (v, min, max) =>
  typeof v === 'string' && v.trim().length >= min && v.trim().length <= max ? v.trim() : null;

/** Every problem at once, keyed by field in the order the form asks, beside the cleaned values.
 * @param {{fullName?:unknown,phone?:unknown,governorate?:unknown,address?:unknown,note?:unknown}} input */
export function checkContact(input) {
  const value = {
    fullName: text(input.fullName, 2, 80),
    phone: normalizeLebanesePhone(input.phone),
    governorate:
      typeof input.governorate === 'string' && governorates.includes(input.governorate)
        ? input.governorate
        : null,
    address: text(input.address, 5, 300),
    note: text(input.note ?? '', 0, 500),
  };
  const codes = {
    fullName: 'INVALID_NAME',
    phone: 'INVALID_PHONE',
    governorate: 'INVALID_GOVERNORATE',
    address: 'INVALID_ADDRESS',
    note: 'INVALID_NOTE',
  };
  const errors = Object.fromEntries(
    Object.entries(codes).filter(([k]) => value[/** @type {keyof typeof value} */ (k)] === null),
  );
  return { value: { ...value, note: value.note || null }, errors };
}
