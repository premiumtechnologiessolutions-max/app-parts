import { randomUUID } from 'node:crypto';
import { ServiceError } from '../../../apps/api/src/service-error.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createRoadsideChangeDecision(client) {
  return async (ctx, input) => {
    if (ctx?.status !== 'active' || !uuid.test(ctx.accountId ?? ''))
      throw new ServiceError('unauthorized', 401);
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).some(
        k => !['changeId', 'version', 'decision', 'currency', 'totalMinor'].includes(k),
      ) ||
      typeof input.changeId !== 'string' ||
      !uuid.test(input.changeId) ||
      !Number.isInteger(input.version) ||
      input.version < 0 ||
      input.version >= 2147483647 ||
      !['approved', 'declined'].includes(input.decision) ||
      !['USD', 'LBP'].includes(input.currency) ||
      typeof input.totalMinor !== 'string' ||
      !/^(0|[1-9][0-9]{0,18})$/.test(input.totalMinor) ||
      BigInt(input.totalMinor) > 9223372036854775807n
    )
      throw new ServiceError('invalid_request', 422);
    try {
      const r = await client.query('SELECT decide_roadside_change($1,$2,$3,$4,$5,$6,$7) AS decision', [
        input.changeId,
        ctx.accountId,
        input.version,
        input.decision,
        input.currency,
        input.totalMinor,
        randomUUID(),
      ]);
      return r.rows[0];
    } catch (e) {
      const status = { 42501: 403, P0002: 404, 40001: 409, 22023: 422 }[e.code];
      if (status) throw new ServiceError('decision_rejected', status);
      throw e;
    }
  };
}
