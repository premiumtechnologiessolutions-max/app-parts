/**
 * Keeps answers that are the same for everybody for a few seconds, so that a hundred people opening the same list ask
 * the database once. Questions that arrive while the answer is being worked out wait for that one. A failure is never
 * kept, and whoever changes what is for sale calls `clear`, so this process never shows its own change late.
 */
export function createMemo({ ttl = 15000, size = 500, now = Date.now } = {}) {
  /** @type {Map<string,{answer:Promise<unknown>,until:number}>} */
  const kept = new Map();
  return {
    /** @template T @param {string} key @param {()=>Promise<T>} work @returns {Promise<T>} */
    get(key, work) {
      const hit = kept.get(key);
      if (hit && hit.until > now()) return /** @type {Promise<T>} */ (hit.answer);
      const answer = work(),
        entry = { answer, until: now() + ttl };
      kept.delete(key); // last in, last out
      kept.set(key, entry);
      if (kept.size > size) {
        const oldest = kept.keys().next();
        if (!oldest.done) kept.delete(oldest.value);
      }
      answer.catch(() => kept.get(key) === entry && kept.delete(key));
      return answer;
    },
    clear: () => kept.clear(),
  };
}
