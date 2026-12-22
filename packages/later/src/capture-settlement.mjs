import { randomUUID } from 'node:crypto';
export function createCaptureSettlement(client) {
  return async (provider, eventId) => {
    for (const value of [provider, eventId])
      if (typeof value !== 'string' || !value.trim() || value.length > 256)
        throw new TypeError('Invalid event identity');
    const r = await client.query('SELECT settle_capture($1,$2,$3,$4) AS outcome', [
      provider,
      eventId,
      randomUUID(),
      randomUUID(),
    ]);
    return { outcome: r.rows[0].outcome };
  };
}
