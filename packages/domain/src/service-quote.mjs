export function calculateServiceQuote(currency, lines) {
  if (!['USD', 'LBP'].includes(currency) || !Array.isArray(lines) || lines.length < 1 || lines.length > 50)
    throw new TypeError('invalid quote');
  let total = 0n;
  const normalized = lines.map(l => {
    if (
      !l ||
      !['part', 'labor', 'travel', 'diagnostic'].includes(l.kind) ||
      typeof l.description !== 'string' ||
      !l.description.trim() ||
      l.description.length > 500 ||
      !Number.isInteger(l.quantity) ||
      l.quantity < 1 ||
      l.quantity > 100 ||
      typeof l.unitMinor !== 'string' ||
      !/^(0|[1-9][0-9]{0,18})$/.test(l.unitMinor)
    )
      throw new TypeError('invalid line');
    const subtotal = BigInt(l.unitMinor) * BigInt(l.quantity);
    total += subtotal;
    if (total > 9223372036854775807n) throw new RangeError('quote overflow');
    return Object.freeze({
      kind: l.kind,
      description: l.description.trim(),
      quantity: l.quantity,
      unitMinor: l.unitMinor,
      subtotalMinor: subtotal.toString(),
    });
  });
  return Object.freeze({ currency, lines: Object.freeze(normalized), totalMinor: total.toString() });
}
