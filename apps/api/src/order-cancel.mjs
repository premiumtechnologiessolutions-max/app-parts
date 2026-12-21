import { randomUUID } from 'node:crypto';
import { ServiceError } from './vehicle-service.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createOrderCancel(client) {
  return async (ctx, id) => {
    if (ctx?.status !== 'active' || typeof ctx.accountId !== 'string' || !uuid.test(ctx.accountId))
      throw new ServiceError('UNAUTHENTICATED', 401);
    if (typeof id !== 'string' || !uuid.test(id)) throw new ServiceError('INVALID_ID', 400);
    try {
      const r = await client.query('SELECT cancel_pending_order($1,$2,$3) AS changed', [
        ctx.accountId,
        id,
        randomUUID(),
      ]);
      return { id, state: 'cancelled', changed: r.rows[0].changed };
    } catch (e) {
      const map = { 42501: ['FORBIDDEN', 403], P0002: ['NOT_FOUND', 404], 40001: ['ORDER_CONFLICT', 409] };
      if (map[e.code]) throw new ServiceError(...map[e.code]);
      throw e;
    }
  };
}
