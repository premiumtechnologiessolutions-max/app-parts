import { normalizeLebanesePhone } from './phone.mjs';

// What the site's admins fill in, checked the same way in the browser and on the server.
/** @param {unknown} v @param {number} min @param {number} max */
const text = (v, min, max) =>
  typeof v === 'string' && v.trim().length >= min && v.trim().length <= max
    ? v.trim().replace(/\s+/g, ' ')
    : null;
/** @template {Record<string,unknown>} T @param {Partial<Record<keyof T,string>>} codes @param {T} value */
const read = (codes, value) => ({
  value,
  errors: Object.fromEntries(Object.entries(codes).filter(([k]) => value[k] === null)),
});

/** A decision about fit. Green on a customer's screen stands on this source, so it cannot be left out.
 * @param {{source?:unknown,status?:unknown}} input */
export const checkReview = ({ source, status }) =>
  read(
    { status: 'INVALID_VERDICT', source: 'INVALID_SOURCE' },
    {
      status: typeof status === 'string' && ['verified', 'incompatible'].includes(status) ? status : null,
      source: text(source, 5, 200),
    },
  );
/** A new shop. The phone may wait: the shop is asked for it before its first confirmation.
 * @param {{shopName?:unknown,phone?:unknown}} input */
export const checkSupplier = ({ shopName, phone }) =>
  read(
    { shopName: 'INVALID_SHOP_NAME', phone: 'INVALID_PHONE' },
    {
      shopName: text(shopName, 2, 80),
      phone: String(phone ?? '').trim() ? normalizeLebanesePhone(phone) : undefined,
    },
  );

/** How long an order may stand still at each step before someone should look at it, in hours. */
export const patience = Object.freeze({ placed: 4, confirmed: 24, agreed: 48, shipped: 96 });
