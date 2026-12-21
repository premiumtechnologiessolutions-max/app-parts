import { ServiceError } from './vehicle-service.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createOrderRead(client) {
  return async (ctx, id) => {
    if (ctx?.status !== 'active' || typeof ctx.accountId !== 'string' || !uuid.test(ctx.accountId))
      throw new ServiceError('UNAUTHENTICATED', 401);
    if (typeof id !== 'string' || !uuid.test(id)) throw new ServiceError('INVALID_ID', 400);
    const r = await client.query(
      "SELECT o.id,o.currency,o.state,o.version::text AS version,o.created_at AS \"createdAt\",COALESCE((SELECT jsonb_agg(jsonb_build_object('line',l.line_no,'quantity',l.quantity::text,'unitMinor',l.unit_minor::text,'offerId',ir.offer_id) ORDER BY l.line_no) FROM order_lines l JOIN inventory_reservations ir ON ir.id=l.reservation_id WHERE l.order_id=o.id),'[]'::jsonb) AS lines FROM orders o WHERE o.id=$1 AND o.buyer_id=$2",
      [id, ctx.accountId],
    );
    if (!r.rows[0]) throw new ServiceError('NOT_FOUND', 404);
    return r.rows[0];
  };
}
