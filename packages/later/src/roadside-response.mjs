import { ServiceError } from '../../../apps/api/src/service-error.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createRoadsideResponse(client) {
  return async (ctx, input) => {
    if (ctx?.status !== 'active' || !uuid.test(ctx.accountId ?? ''))
      throw new ServiceError('unauthorized', 401);
    if (
      !input ||
      typeof input !== 'object' ||
      Object.keys(input).some(k => !['assignmentId', 'version', 'accept'].includes(k)) ||
      !uuid.test(input.assignmentId ?? '') ||
      !Number.isInteger(input.version) ||
      input.version < 0 ||
      input.version >= 2147483647 ||
      typeof input.accept !== 'boolean'
    )
      throw new ServiceError('invalid_request', 422);
    try {
      const r = await client.query('SELECT respond_roadside_assignment($1,$2,$3,$4) AS outcome', [
        input.assignmentId,
        ctx.accountId,
        input.version,
        input.accept,
      ]);
      return r.rows[0];
    } catch (e) {
      const status = { 42501: 403, P0002: 404, 40001: 409 }[e.code];
      if (status) throw new ServiceError('response_rejected', status);
      throw e;
    }
  };
}
