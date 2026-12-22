// The few things the server takes from node:crypto, for a browser. All chance comes from the browser's own source.
import { sha256 } from '@noble/hashes/sha2.js';

const text = new TextEncoder();
/** Bytes that can write themselves as hex or base64url, as Node's do. */
class Bytes extends Uint8Array {
  toString(how) {
    if (how === 'hex') return [...this].map(b => b.toString(16).padStart(2, '0')).join('');
    const s = btoa(String.fromCharCode(...this));
    return how === 'base64url' ? s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : s;
  }
}
export const randomUUID = () => crypto.randomUUID();
export const randomBytes = n => crypto.getRandomValues(new Bytes(n));
export function randomInt(max) {
  const one = new Uint32Array(1),
    fair = Math.floor(2 ** 32 / max) * max;
  do crypto.getRandomValues(one);
  while (one[0] >= fair);
  return one[0] % max;
}
export function createHash() {
  const hash = sha256.create();
  return {
    update(data) {
      hash.update(typeof data === 'string' ? text.encode(data) : data);
      return this;
    },
    digest(how) {
      const bytes = Bytes.from(hash.digest());
      return how ? bytes.toString(how) : bytes;
    },
  };
}
