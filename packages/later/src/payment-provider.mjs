// Provider adapters must verify raw signed payloads before returning normalized events.
export function validateCapture(event) {
  if (!event || typeof event !== 'object' || event.type !== 'capture.succeeded')
    throw new TypeError('Invalid capture');
  for (const key of ['provider', 'eventId', 'reference'])
    if (typeof event[key] !== 'string' || !event[key].trim() || event[key].length > 256)
      throw new TypeError('Invalid ' + key);
  if (
    typeof event.currency !== 'string' ||
    !/^[A-Z]{3}$/.test(event.currency) ||
    typeof event.amountMinor !== 'string' ||
    !/^[1-9][0-9]{0,18}$/.test(event.amountMinor) ||
    BigInt(event.amountMinor) > 9223372036854775807n
  )
    throw new TypeError('Invalid amount');
  return Object.freeze({
    type: event.type,
    provider: event.provider,
    eventId: event.eventId,
    reference: event.reference,
    currency: event.currency,
    amountMinor: event.amountMinor,
  });
}
export function matchCapture(intent, event) {
  const e = validateCapture(event);
  return (
    intent.provider === e.provider &&
    intent.providerReference === e.reference &&
    intent.currency === e.currency &&
    intent.amountMinor === e.amountMinor
  );
}
