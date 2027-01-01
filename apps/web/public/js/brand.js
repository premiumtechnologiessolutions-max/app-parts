import { market } from './domain/market.mjs';
export const brand = market.brand;
/** The name inside a sentence or a title. Without the marks, Arabic text would show it as "Auto Parts 961". */
export const brandIn = `\u2066${brand}\u2069`;
