// Integer minor units represented by bigint; serialize as decimal strings at API boundaries.
export function validateJournal(currency, lines) {
  if (
    typeof currency !== 'string' ||
    !/^[A-Z]{3}$/.test(currency) ||
    !Array.isArray(lines) ||
    lines.length < 2
  )
    throw new Error('Invalid journal');
  let balance = 0n;
  for (const l of lines) {
    if (
      !l ||
      typeof l.accountId !== 'string' ||
      !l.accountId.trim() ||
      typeof l.amount !== 'bigint' ||
      l.amount === 0n ||
      l.currency !== currency
    )
      throw new Error('Invalid journal line');
    balance += l.amount;
  }
  if (balance !== 0n) throw new Error('Unbalanced journal');
  return true;
}
