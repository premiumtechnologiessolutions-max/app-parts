const coverage = ['b', 'm', 't', 'a'];
/** @param {string|undefined} id @param {string} kind */
export const quoteKey = (id, kind) => 'lb.quotes.' + (id ?? 'guest') + '.' + kind;
/** @param {string} id */
export function removeQuotes(id) {
  try {
    for (const kind of coverage) localStorage.removeItem(quoteKey(id, kind));
  } catch {
    return false;
  }
  return true;
}
