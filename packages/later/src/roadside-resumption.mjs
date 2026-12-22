import { randomUUID } from 'node:crypto';
import { ServiceError } from '../../../apps/api/src/service-error.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validId = value => typeof value === 'string' && uuid.test(value);
const allowed = new Set(['assignmentId', 'assessmentId', 'version']);
const rejected = { 42501: 403, P0002: 404, 40001: 409, 23505: 409 };

function createCommand(client, sql, responseState, errorCode) {
  return async (ctx, input) => {
    if (ctx?.status !== 'active' || !validId(ctx.accountId)) throw new ServiceError('unauthorized', 401);
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).some(key => !allowed.has(key)) ||
      !validId(input.assignmentId) ||
      !validId(input.assessmentId) ||
      !Number.isInteger(input.version) ||
      input.version < 0 ||
      input.version >= 2147483647
    ) {
      throw new ServiceError('invalid_request', 422);
    }
    const id = randomUUID();
    try {
      const result = await client.query(sql, [
        id,
        input.assignmentId,
        ctx.accountId,
        input.version,
        input.assessmentId,
        randomUUID(),
      ]);
      return { id, executionState: responseState, version: result.rows[0].version };
    } catch (error) {
      if (rejected[error.code]) throw new ServiceError(errorCode, rejected[error.code]);
      throw error;
    }
  };
}
// Internal adapters: actor comes only from authenticated context. Database
// transaction remains the authority for ownership, safety and current scope.
export function createRoadsideCustomerRelease(client) {
  return createCommand(
    client,
    'SELECT authorize_roadside_customer_release($1,$2,$3,$4,$5,$6) AS version',
    'stopped',
    'customer_release_rejected',
  );
}
export function createRoadsideResume(client) {
  return createCommand(
    client,
    'SELECT resume_roadside_service($1,$2,$3,$4,$5,$6) AS version',
    'resumed',
    'service_resume_rejected',
  );
}
