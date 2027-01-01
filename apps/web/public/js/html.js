// Escaping by default: only markup produced by html`` or raw() goes in untouched.
class Markup {
  /** @param {string} s */
  constructor(s) {
    this.s = s;
  }
  toString() {
    return this.s;
  }
}
/** @type {Record<string,string>} */
const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** @param {unknown} v @returns {string} */
const put = v =>
  v == null || v === false
    ? ''
    : Array.isArray(v)
      ? v.map(put).join('')
      : v instanceof Markup
        ? v.s
        : String(v).replace(/[&<>"']/g, c => map[c]);
/** @param {string} s */
export const raw = s => new Markup(s);
/** @param {TemplateStringsArray} parts @param {...unknown} values */
export const html = (parts, ...values) =>
  new Markup(parts.reduce((out, p, i) => out + put(values[i - 1]) + p));
