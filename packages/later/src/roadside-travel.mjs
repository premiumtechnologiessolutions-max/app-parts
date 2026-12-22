import { randomUUID } from 'node:crypto';
import { ServiceError } from '../../../apps/api/src/service-error.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createRoadsideTravel(client) {
  return async (ctx, input) => {
    if (ctx?.status !== 'active' || !uuid.test(ctx.accountId ?? ''))
      throw new ServiceError('unauthorized', 401);
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).some(k => !['assignmentId', 'version', 'next'].includes(k)) ||
      typeof input.assignmentId !== 'string' ||
      !uuid.test(input.assignmentId) ||
      !Number.isInteger(input.version) ||
      input.version < 0 ||
      input.version >= 2147483647 ||
      !['en_route', 'arrived'].includes(input.next)
    )
      throw new ServiceError('invalid_request', 422);
    try {
      const r = await client.query('SELECT advance_roadside_travel($1,$2,$3,$4,$5) AS version', [
        input.assignmentId,
        ctx.accountId,
        input.version,
        input.next,
        randomUUID(),
      ]);
      return { state: input.next, version: r.rows[0].version };
    } catch (e) {
      const status = { 42501: 403, P0002: 404, 40001: 409 }[e.code];
      if (status) throw new ServiceError('transition_rejected', status);
      throw e;
    }
  };
}
