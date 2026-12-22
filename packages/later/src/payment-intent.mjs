import { randomUUID } from 'node:crypto';
import { ServiceError } from '../../../apps/api/src/service-error.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createPaymentIntent(client) {
  return async (ctx, orderId) => {
    if (ctx?.status !== 'active' || typeof ctx.accountId !== 'string' || !uuid.test(ctx.accountId))
      throw new ServiceError('UNAUTHENTICATED', 401);
    if (typeof orderId !== 'string' || !uuid.test(orderId)) throw new ServiceError('INVALID_ID', 400);
    try {
      const r = await client.query('SELECT create_payment_intent($1,$2,$3) AS id', [
        ctx.accountId,
        orderId,
        randomUUID(),
      ]);
      return { id: r.rows[0].id };
    } catch (e) {
      const map = {
        42501: ['FORBIDDEN', 403],
        P0002: ['NOT_FOUND', 404],
        40001: ['PAYMENT_CONFLICT', 409],
        22023: ['INVALID_TOTAL', 422],
      };
      if (map[e.code]) throw new ServiceError(...map[e.code]);
      throw e;
    }
  };
}
