import { randomUUID } from 'node:crypto';
import { ServiceError } from '../../../apps/api/src/service-error.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createCheckoutService(client) {
  return async (ctx, input) => {
    if (ctx?.status !== 'active' || typeof ctx.accountId !== 'string' || !uuid.test(ctx.accountId))
      throw new ServiceError('UNAUTHENTICATED', 401);
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).some(k => !['requestId', 'offerId', 'quantity', 'version'].includes(k)) ||
      ![input.requestId, input.offerId].every(x => typeof x === 'string' && uuid.test(x)) ||
      !Number.isInteger(input.quantity) ||
      input.quantity < 1 ||
      input.quantity > 100 ||
      !Number.isInteger(input.version) ||
      input.version < 0 ||
      input.version > 2147483647
    )
      throw new ServiceError('INVALID_CHECKOUT', 400);
    try {
      const r = await client.query('SELECT checkout_single_offer($1,$2,$3,$4,$5,$6,$7,$8) AS id', [
        ctx.accountId,
        input.requestId,
        input.offerId,
        input.quantity,
        input.version,
        randomUUID(),
        randomUUID(),
        randomUUID(),
      ]);
      return { id: r.rows[0].id };
    } catch (e) {
      const map = {
        42501: ['FORBIDDEN', 403],
        P0002: ['OFFER_UNAVAILABLE', 404],
        40001: ['CHECKOUT_CONFLICT', 409],
        23503: ['OFFER_UNAVAILABLE', 404],
      };
      if (map[e.code]) throw new ServiceError(...map[e.code]);
      throw e;
    }
  };
}
