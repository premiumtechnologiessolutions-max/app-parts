import { calculateServiceQuote } from './service-quote.mjs';
export function summarizeChangeOrders(primary, changes) {
  if (
    !primary ||
    !['USD', 'LBP'].includes(primary.currency) ||
    typeof primary.totalMinor !== 'string' ||
    !/^(0|[1-9][0-9]{0,18})$/.test(primary.totalMinor) ||
    !Array.isArray(changes)
  )
    throw new TypeError('invalid authorization');
  let total = BigInt(primary.totalMinor);
  const seen = new Set();
  for (const c of changes) {
    if (
      !c ||
      typeof c.id !== 'string' ||
      !c.id.trim() ||
      seen.has(c.id) ||
      c.currency !== primary.currency ||
      !['approved', 'declined', 'pending', 'expired'].includes(c.decision)
    )
      throw new TypeError('invalid change');
    seen.add(c.id);
    const quote = calculateServiceQuote(c.currency, c.lines);
    if (c.decision === 'approved') total += BigInt(quote.totalMinor);
  }
  if (total > 9223372036854775807n) throw new RangeError('authorization overflow');
  return { currency: primary.currency, authorizedMinor: total.toString() };
}
