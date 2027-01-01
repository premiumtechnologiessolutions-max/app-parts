import { store } from './store.js';

/** Numbers and prices inside an Arabic sentence keep their own direction. */
export const ltr = s => `\u2066${s}\u2069`;
export const arCount = (n, one, two, few, many) =>
  n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`;
export const enCount = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const kmText = n => n.toLocaleString('en-US');
/**
 * A set of words loaded with the screen that uses them.
 * @template A,B
 * @param {{ar:A & object,en:B & object}} both
 * @returns {A|B}
 */
export function wordsOf(both) {
  return new Proxy(both.ar, { get: (_, k) => both[store.lang][k] });
}
