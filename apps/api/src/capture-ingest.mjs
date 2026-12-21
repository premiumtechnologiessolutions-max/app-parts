import { createHash } from 'node:crypto';
import { validateCapture } from './payment-provider.mjs';
export function createCaptureIngest({ client, verify, provider }) {
  if (typeof verify !== 'function' || typeof provider !== 'string' || !provider.trim())
    throw new TypeError('Missing verifier');
  return async (raw, headers) => {
    if (!Buffer.isBuffer(raw) || raw.length === 0 || raw.length > 262144)
      throw new TypeError('Invalid payload');
    const event = validateCapture(await verify(raw, headers));
    if (event.provider !== provider) throw new TypeError('Provider mismatch');
    const digest = createHash('sha256').update(raw).digest('hex');
    const r = await client.query('SELECT record_verified_capture($1,$2,$3,$4,$5,$6) AS inserted', [
      event.provider,
      event.eventId,
      event.reference,
      event.currency,
      event.amountMinor,
      digest,
    ]);
    return { inserted: r.rows[0].inserted };
  };
}
