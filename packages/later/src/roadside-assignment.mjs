import { randomUUID } from 'node:crypto';
import { ServiceError } from '../../../apps/api/src/service-error.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createRoadsideAssignment(client) {
  return async (ctx, input) => {
    if (ctx?.status !== 'active' || !uuid.test(ctx.accountId ?? ''))
      throw new ServiceError('unauthorized', 401);
    if (
      !input ||
      Object.keys(input).some(k => !['requestId', 'organizationId', 'technicianId', 'version'].includes(k)) ||
      ![input.requestId, input.organizationId, input.technicianId].every(
        v => typeof v === 'string' && uuid.test(v),
      ) ||
      !Number.isInteger(input.version) ||
      input.version < 0 ||
      input.version >= 2147483647
    )
      throw new ServiceError('invalid_request', 422);
    try {
      const r = await client.query('SELECT assign_roadside($1,$2,$3,$4,$5,$6) AS id', [
        input.requestId,
        input.organizationId,
        input.technicianId,
        ctx.accountId,
        input.version,
        randomUUID(),
      ]);
      return { id: r.rows[0].id, state: 'assigned' };
    } catch (e) {
      const status = { 42501: 403, P0002: 404, 40001: 409, 23505: 409 }[e.code];
      if (status) throw new ServiceError('assignment_rejected', status);
      throw e;
    }
  };
}
