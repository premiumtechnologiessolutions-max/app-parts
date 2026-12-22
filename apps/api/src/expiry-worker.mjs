import { randomUUID } from 'node:crypto';
export async function expireBatch(client, { limit = 50 } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new RangeError('Invalid batch limit');
  const result = await client.query(
    "SELECT o.id FROM orders o JOIN order_lines l ON l.order_id=o.id JOIN inventory_reservations r ON r.id=l.reservation_id WHERE o.state='pending_payment' AND r.state='active' AND r.expires_at<=clock_timestamp() ORDER BY r.expires_at,o.id LIMIT $1",
    [limit],
  );
  let expired = 0,
    failed = 0;
  for (const { id } of result.rows) {
    try {
      const r = await client.query('SELECT expire_pending_order($1,$2) AS expired', [id, randomUUID()]);
      if (r.rows[0].expired) expired++;
    } catch {
      failed++;
    }
  }
  return { scanned: result.rows.length, expired, failed };
}
