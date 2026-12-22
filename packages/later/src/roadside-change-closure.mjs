import { randomUUID } from 'node:crypto';
import { ServiceError } from '../../../apps/api/src/service-error.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = value => typeof value === 'string' && uuid.test(value);
const closureSql = 'SELECT close_roadside_change($1,$2,$3,$4,$5) AS version';

export function createRoadsideChangeWithdrawal(client) {
  return async (ctx, input) => {
    if (ctx?.status !== 'active' || !isId(ctx.accountId)) throw new ServiceError('unauthorized', 401);
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).some(k => !['changeId', 'version'].includes(k)) ||
      !isId(input.changeId) ||
      !Number.isInteger(input.version) ||
      input.version < 0 ||
      input.version >= 2147483647
    )
      throw new ServiceError('invalid_request', 422);
    try {
      const { rows } = await client.query(closureSql, [
        input.changeId,
        ctx.accountId,
        input.version,
        'withdrawn',
        randomUUID(),
      ]);
      return { changeId: input.changeId, state: 'withdrawn', version: rows[0].version };
    } catch (error) {
      const status = { 42501: 403, P0002: 404, 40001: 409, 23505: 409 }[error.code];
      if (status) throw new ServiceError('withdrawal_rejected', status);
      throw error;
    }
  };
}

// One candidate per aggregate per pass. A stale revision is retried by the
// next scheduled/manual pass, rather than bypassing optimistic concurrency.
export async function expireRoadsideChangeBatch(client, { limit = 50 } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new RangeError('invalid batch limit');
  const { rows } = await client.query(
    `
    SELECT id,version FROM (
      SELECT DISTINCT ON (r.id) c.id,r.version,c.expires_at
      FROM roadside_change_orders c
      JOIN roadside_assignments a ON a.id=c.assignment_id
      JOIN roadside_requests r ON r.id=a.request_id
      WHERE c.sealed AND c.expires_at<=clock_timestamp() AND a.ended_at IS NULL AND r.state='arrived'
        AND NOT EXISTS(SELECT 1 FROM roadside_change_decisions d WHERE d.change_id=c.id)
        AND NOT EXISTS(SELECT 1 FROM roadside_change_closures cl WHERE cl.change_id=c.id)
      ORDER BY r.id,c.expires_at,c.id
    ) candidates ORDER BY expires_at,id LIMIT $1`,
    [limit],
  );
  const result = { scanned: rows.length, expired: 0, skipped: 0, failed: 0 };
  for (const row of rows) {
    try {
      await client.query(closureSql, [row.id, null, row.version, 'expired', randomUUID()]);
      result.expired++;
    } catch (error) {
      if (['40001', '23505', 'P0002'].includes(error.code)) result.skipped++;
      else result.failed++;
    }
  }
  return result;
}
