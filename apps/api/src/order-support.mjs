import { isUuid } from './shop.mjs';
import { ServiceError } from './service-error.mjs';
const missing = () => new ServiceError('NOT_FOUND', 404);
const invalid = () => new ServiceError('INVALID_CASE', 422);
const conflicts = () => new ServiceError('CASE_CONFLICT', 409);
const fields = `x.id,x.kind,x.created_at AS "createdAt",CASE WHEN done.case_id IS NOT NULL THEN 'closed' WHEN work.case_id IS NOT NULL THEN 'review' ELSE 'open' END AS stage,done.outcome`;
const joins = `FROM order_cases x JOIN orders o ON o.id=x.order_id JOIN cod_orders c ON c.order_id=x.order_id
LEFT JOIN case_steps work ON work.case_id=x.id AND work.stage='review' LEFT JOIN case_steps done ON done.case_id=x.id AND done.stage='closed'`;
export function orderSupport(client, admin) {
  return {
    async mine(ctx, id) {
      if (!isUuid(id)) throw missing();
      const { rows } = await client.query(
        `SELECT ${fields} ${joins} WHERE x.order_id=$1 AND o.buyer_id=$2 ORDER BY x.created_at,x.id`,
        [id, ctx.accountId],
      );
      return rows;
    },
    async open(ctx, id, body) {
      if (!isUuid(id)) throw missing();
      if (!['complaint', 'return', 'warranty'].includes(body?.kind) || Object.keys(body).length !== 1)
        throw invalid();
      const args = [id, ctx.accountId, body.kind];
      const { rows } = await client.query(
        `INSERT INTO order_cases(order_id,kind)
 SELECT o.id,$3 FROM orders o JOIN cod_orders c ON c.order_id=o.id WHERE o.id=$1 AND o.buyer_id=$2 AND ($3='complaint' OR o.state='delivered')
 ON CONFLICT(order_id,kind) DO NOTHING RETURNING id`,
        args,
      );
      if (rows.length) return rows[0];
      const same = await client.query(
        'SELECT x.id FROM order_cases x JOIN orders o ON o.id=x.order_id WHERE o.id=$1 AND o.buyer_id=$2 AND x.kind=$3',
        args,
      );
      if (!same.rows[0]) throw missing();
      return same.rows[0];
    },
    async queue(ctx, query) {
      if (!(await admin.who(ctx))) throw missing();
      const page = query.get('page') ?? '1';
      if (!/^[1-9]\d{0,4}$/.test(page)) throw invalid();
      const { rows } = await client.query(
        `SELECT ${fields},x.order_id AS "orderId",s.name AS supplier,o.state
 ${joins} JOIN organizations s ON s.id=c.organization_id
 WHERE done.case_id IS NULL AND o.buyer_id<>$1 AND NOT EXISTS(SELECT 1 FROM memberships m WHERE m.account_id=$1 AND m.organization_id=c.organization_id)
 ORDER BY x.created_at,x.id LIMIT 26 OFFSET $2`,
        [ctx.accountId, (Number(page) - 1) * 25],
      );
      return { items: rows.slice(0, 25), more: rows.length > 25, page: Number(page) };
    },
    async decide(ctx, id, body) {
      if (!isUuid(id) || !(await admin.who(ctx))) throw missing();
      const action = body?.action;
      if (
        !['review', 'resolved', 'contact_supplier', 'outside_terms'].includes(action) ||
        Object.keys(body).length !== 1
      )
        throw invalid();
      const stage = action === 'review' ? 'review' : 'closed';
      try {
        const { rows } = await client.query(
          'INSERT INTO case_steps(case_id,actor_id,stage,outcome) VALUES($1,$2,$3,$4) RETURNING stage',
          [id, ctx.accountId, stage, stage === 'review' ? null : action],
        );
        return rows[0];
      } catch (e) {
        if (['42501', '23503'].includes(e.code)) throw missing();
        if (['23505', '23514'].includes(e.code)) throw conflicts();
        throw e;
      }
    },
    async performance(ctx) {
      const { rows } = await client.query(
        `SELECT s.name,s.id,
 count(o.id)::int AS placed,count(o.id) FILTER(WHERE o.state='delivered')::int AS delivered,
 count(o.id) FILTER(WHERE o.state='cancelled')::int AS cancelled,
 count(o.id) FILTER(WHERE o.state='processing' AND c.confirmed_at IS NULL)::int AS awaiting
 FROM memberships m JOIN organizations s ON s.id=m.organization_id AND s.status='active'
 LEFT JOIN cod_orders c ON c.organization_id=s.id AND c.placed_at>=now()-interval '30 days'
 LEFT JOIN orders o ON o.id=c.order_id WHERE m.role='supplier' AND m.account_id=$1 GROUP BY s.id ORDER BY s.name,s.id`,
        [ctx.accountId],
      );
      return rows;
    },
  };
}
