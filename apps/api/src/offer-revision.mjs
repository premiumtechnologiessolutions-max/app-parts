import { ServiceError } from './vehicle-service.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createOfferRevision(client) {
  return async (ctx, org, offer, input) => {
    if (ctx?.status !== 'active' || typeof ctx.accountId !== 'string' || !uuid.test(ctx.accountId))
      throw new ServiceError('UNAUTHENTICATED', 401);
    if (
      ![org, offer].every(x => typeof x === 'string' && uuid.test(x)) ||
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).some(k => !['version', 'unitMinor', 'stock'].includes(k)) ||
      ![input.version, input.unitMinor, input.stock].every(x => Number.isSafeInteger(x) && x >= 0) ||
      input.version >= 2147483647
    )
      throw new ServiceError('INVALID_REVISION', 400);
    try {
      const r = await client.query('SELECT revise_supplier_offer($1,$2,$3,$4,$5,$6) AS version', [
        ctx.accountId,
        org,
        offer,
        input.version,
        input.unitMinor,
        input.stock,
      ]);
      return { id: offer, version: r.rows[0].version };
    } catch (e) {
      const map = { 42501: ['FORBIDDEN', 403], P0002: ['NOT_FOUND', 404], 40001: ['REVISION_CONFLICT', 409] };
      if (map[e.code]) throw new ServiceError(...map[e.code]);
      throw e;
    }
  };
}
