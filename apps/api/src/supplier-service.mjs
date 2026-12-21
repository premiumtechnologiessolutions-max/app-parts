import { randomUUID } from 'node:crypto';
import { ServiceError } from './vehicle-service.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createSupplierService(client) {
  return {
    async createDraft(ctx, org, input) {
      if (ctx?.status !== 'active' || typeof ctx.accountId !== 'string' || !uuid.test(ctx.accountId))
        throw new ServiceError('UNAUTHENTICATED', 401);
      if (
        typeof org !== 'string' ||
        !uuid.test(org) ||
        !input ||
        typeof input !== 'object' ||
        Array.isArray(input) ||
        Object.keys(input).some(k => !['partId', 'condition', 'currency', 'unitMinor', 'stock'].includes(k))
      )
        throw new ServiceError('INVALID_OFFER', 400);
      const { partId, condition, currency, unitMinor, stock } = input;
      if (
        typeof partId !== 'string' ||
        !uuid.test(partId) ||
        !['new', 'used', 'remanufactured'].includes(condition) ||
        typeof currency !== 'string' ||
        !/^[A-Z]{3}$/.test(currency) ||
        !Number.isSafeInteger(unitMinor) ||
        unitMinor < 0 ||
        !Number.isSafeInteger(stock) ||
        stock < 0
      )
        throw new ServiceError('INVALID_OFFER', 400);
      const id = randomUUID();
      try {
        await client.query('SELECT create_supplier_offer($1,$2,$3,$4,$5,$6,$7,$8)', [
          id,
          ctx.accountId,
          org,
          partId,
          condition,
          currency,
          unitMinor,
          stock,
        ]);
      } catch (e) {
        if (e.code === '42501') throw new ServiceError('FORBIDDEN', 403);
        if (e.code === '23503') throw new ServiceError('UNKNOWN_REFERENCE', 422);
        throw e;
      }
      return { id, status: 'draft' };
    },
  };
}
