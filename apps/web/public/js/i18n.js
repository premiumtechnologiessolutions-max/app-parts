import { usdText } from './domain/money.mjs';
import { store } from './store.js';
import { ar } from './locales/ar.js';
import { en } from './locales/en.js';
const words = { ar, en };
export const dictionaries = words;
/** @type {typeof ar | typeof en} */
export const t = new Proxy(ar, { get: (_, k) => words[store.lang][k] });
export const errorText = e => t.err[e?.code] ?? t.err.other;
export const pick = o => o?.[store.lang] ?? '';
export const carName = c =>
  store.lang === 'ar' ? `${c.makeAr ?? c.make} ${c.modelAr ?? c.model}` : `${c.make} ${c.model}`;
export const money = minor => '$' + usdText(minor, { group: true });
export const when = (d, { year = true } = {}) =>
  new Date(d).toLocaleDateString(store.lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    ...(year && { year: 'numeric' }),
  });
// Seeded descriptions carry both languages as "ar | en"; plain text shows as is.
export const describe = s => {
  const [a, b] = String(s ?? '').split(' | ');
  return b ? (store.lang === 'ar' ? a : b) : a;
};
