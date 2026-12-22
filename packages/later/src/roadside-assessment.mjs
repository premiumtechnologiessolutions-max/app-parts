import { randomUUID } from 'node:crypto';
import { ServiceError } from '../../../apps/api/src/service-error.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validText = x => typeof x === 'string' && x.trim().length > 0 && x.length <= 4000;
export function createRoadsideAssessment(client) {
  return async (ctx, input) => {
    if (ctx?.status !== 'active' || !uuid.test(ctx.accountId ?? ''))
      throw new ServiceError('unauthorized', 401);
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).some(
        k => !['assignmentId', 'version', 'findings', 'recommendation', 'safetyState'].includes(k),
      ) ||
      typeof input.assignmentId !== 'string' ||
      !uuid.test(input.assignmentId) ||
      !Number.isInteger(input.version) ||
      input.version < 0 ||
      input.version >= 2147483647 ||
      !validText(input.findings) ||
      !validText(input.recommendation) ||
      !['unknown', 'unsafe', 'safe_to_service'].includes(input.safetyState)
    )
      throw new ServiceError('invalid_request', 422);
    const id = randomUUID();
    try {
      const r = await client.query('SELECT record_roadside_assessment($1,$2,$3,$4,$5,$6,$7) AS version', [
        id,
        input.assignmentId,
        ctx.accountId,
        input.version,
        input.findings.trim(),
        input.recommendation.trim(),
        input.safetyState,
      ]);
      return { id, version: r.rows[0].version };
    } catch (e) {
      const status = { 42501: 403, P0002: 404, 40001: 409 }[e.code];
      if (status) throw new ServiceError('assessment_rejected', status);
      throw e;
    }
  };
}
