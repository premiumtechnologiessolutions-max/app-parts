import { parseCount, parseDollars } from './money.mjs';

// What a supplier fills in, checked the same way in the browser and on the server.
export const conditions = Object.freeze(['new', 'remanufactured', 'used']);
export const maxDeliveryMinor = 50000;
export const maxCars = 300;
export const maxPriceMinor = 10000000;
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

/** Price and stock, as typed.
 * @param {{price?:unknown,stock?:unknown}} input */
export function checkOffer({ price, stock }) {
  const cents = parseDollars(price);
  return read(
    { price: 'INVALID_PRICE', stock: 'INVALID_STOCK' },
    { price: cents !== null && cents > 0 && cents <= maxPriceMinor ? cents : null, stock: parseCount(stock) },
  );
}
/**
 * A part that is not in the catalogue yet. `kinds` is the list of known part kinds.
 * A used part may have lost its number: `unnumbered` says so on purpose, and the number comes back undefined.

 * @param {{kind?:unknown,maker?:unknown,number?:unknown,description?:unknown,unnumbered?:unknown}} input @param {object} kinds @param {string} condition */
export function checkNewPart({ kind, maker, number, description, unnumbered }, kinds, condition) {
  const no = text(number, 2, 40),
    without = !!unnumbered && condition === 'used';
  return read(
    {
      kind: 'INVALID_KIND',
      maker: 'INVALID_MAKER',
      number: 'INVALID_NUMBER',
      description: 'INVALID_DETAILS',
    },
    {
      kind: typeof kind === 'string' && Object.hasOwn(kinds, kind) ? kind : null,
      maker: text(maker, 2, 60),
      // Part numbers are printed in Latin letters and digits everywhere.
      number: without ? undefined : no && /^[A-Za-z0-9][A-Za-z0-9 ./_-]*$/.test(no) ? no.toUpperCase() : null,
      description: text(description, 2, 120)?.replaceAll('|', '/') ?? null,
    },
  );
}
/** Zero is a real answer: free delivery. Empty is not.
 * @param {unknown} input */
export function checkDelivery(input) {
  const cents = parseDollars(input);
  return cents !== null && cents <= maxDeliveryMinor ? cents : null;
}
