import { randomUUID } from 'node:crypto';
import { ServiceError } from '../../../apps/api/src/service-error.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createRoadsideExecution(client) {
  return async (ctx, input) => {
    if (ctx?.status !== 'active' || !uuid.test(ctx.accountId ?? ''))
      throw new ServiceError('unauthorized', 401);
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).some(k => !['assignmentId', 'quoteId', 'version'].includes(k)) ||
      ![input.assignmentId, input.quoteId].every(v => typeof v === 'string' && uuid.test(v)) ||
      !Number.isInteger(input.version) ||
      input.version < 0 ||
      input.version >= 2147483647
    )
      throw new ServiceError('invalid_request', 422);
    try {
      const r = await client.query('SELECT start_roadside_service($1,$2,$3,$4,$5) AS version', [
        input.assignmentId,
        ctx.accountId,
        input.quoteId,
        input.version,
        randomUUID(),
      ]);
      return { executionState: 'started', version: r.rows[0].version };
    } catch (e) {
      const status = { 42501: 403, P0002: 404, 40001: 409, 23505: 409 }[e.code];
      if (status) throw new ServiceError('execution_rejected', status);
      throw e;
    }
  };
}
