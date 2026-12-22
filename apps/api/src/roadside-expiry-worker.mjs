import { randomUUID } from 'node:crypto';
export async function expireRoadsideBatch(client, { limit = 50 } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new RangeError('invalid batch limit');
  const { rows } = await client.query(
    'SELECT id FROM roadside_assignments WHERE ended_at IS NULL AND accepted_at IS NULL AND response_deadline<=clock_timestamp() ORDER BY response_deadline,id LIMIT $1',
    [limit],
  );
  const result = { scanned: rows.length, expired: 0, skipped: 0, failed: 0 };
  for (const row of rows) {
    try {
      const r = await client.query('SELECT expire_roadside_assignment($1,$2) AS expired', [
        row.id,
        randomUUID(),
      ]);
      if (r.rows[0].expired) result.expired++;
      else result.skipped++;
    } catch {
      result.failed++;
    }
  }
  return result;
}
