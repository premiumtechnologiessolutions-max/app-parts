import { isDay, today } from '../../../packages/domain/src/car-book.mjs';
import { parseExpense, validExpense } from '../../../packages/domain/src/expenses.mjs';
import { isUuid } from './shop.mjs';
import { ServiceError } from './service-error.mjs';

// Only include this in the owner's garage, never in a shared history.
export const spendingNow = `(SELECT jsonb_build_object(
 'USD',coalesce(sum(amount) FILTER(WHERE currency='USD'),0)::text,
 'LBP',coalesce(sum(amount) FILTER(WHERE currency='LBP'),0)::text,
 'month',to_char(today_here(),'YYYY-MM'))
 FROM (
 SELECT amount,currency FROM vehicle_expenses WHERE vehicle_id=v.id AND paid_on BETWEEN date_trunc('month',today_here())::date AND today_here()
 UNION ALL
 SELECT cost_minor,'USD' FROM maintenance_records WHERE vehicle_id=v.id AND cost_minor>0 AND performed_at >= date_trunc('month',today_here()::timestamp) AT TIME ZONE 'Asia/Beirut' AND performed_at < (today_here()+1)::timestamp AT TIME ZONE 'Asia/Beirut'
 ) payments) AS spending`;
const owner = 'SELECT id FROM vehicles WHERE id=$1 AND owner_id=$2 AND archived_at IS NULL';
const missing = () => new ServiceError('NOT_FOUND', 404);
const refuse = () => new ServiceError('INVALID_EXPENSE', 422);
const size = 25;
export function expenseMethods(ask, mustBe) {
  return {
    async expenses(ctx, id, query) {
      const month = query.get('month') ?? today().slice(0, 7),
        page = query.get('page') ?? '0';
      if (
        !isDay(month + '-01') ||
        month < '1900-01' ||
        month > today().slice(0, 7) ||
        !/^\d{1,5}$/.test(page)
      )
        throw refuse();
      // One snapshot for both totals and the paginated month, even during a concurrent save.
      const [row] = await ask(
        `WITH car AS (${owner}), payments AS (
 SELECT e.id,e.paid_on AS day,e.category,e.amount,e.currency,'expense' AS source
 FROM vehicle_expenses e JOIN car ON car.id=e.vehicle_id WHERE e.paid_on >= $3::date AND e.paid_on < $3::date + interval '1 year'
 UNION ALL
 SELECT m.id,(m.performed_at AT TIME ZONE 'Asia/Beirut')::date,m.topic,m.cost_minor,'USD','book'
 FROM maintenance_records m JOIN car ON car.id=m.vehicle_id WHERE m.cost_minor>0
 AND m.performed_at >= $3::date::timestamp AT TIME ZONE 'Asia/Beirut'
 AND m.performed_at < ($3::date+interval '1 year') AT TIME ZONE 'Asia/Beirut'
 ), grouped AS (
 SELECT to_char(day,'YYYY-MM') AS month,source,category,currency,sum(amount)::text AS amount
 FROM payments GROUP BY 1,2,3,4
 ), recent AS (
 SELECT id,to_char(day,'YYYY-MM-DD') AS "on",source,category,currency,amount::text AS amount
 FROM payments WHERE day >= $4::date AND day < $4::date + interval '1 month'
 ORDER BY day DESC,id DESC LIMIT ${size + 1} OFFSET $5
 )
 SELECT coalesce((SELECT jsonb_agg(g ORDER BY month DESC,source,category,currency) FROM grouped g),'[]') AS summary,
 coalesce((SELECT jsonb_agg(r ORDER BY "on" DESC,id DESC) FROM recent r),'[]') AS entries FROM car`,
        [mustBe(id), ctx.accountId, month.slice(0, 4) + '-01-01', month + '-01', Number(page) * size],
      );
      if (!row) throw missing();
      return {
        month,
        page: Number(page),
        summary: row.summary,
        more: row.entries.length > size,
        entries: row.entries.slice(0, size),
      };
    },
    async addExpense(ctx, id, v) {
      if (!validExpense(v, today()) || !isUuid(v.id)) throw refuse();
      const args = [
        mustBe(id),
        ctx.accountId,
        v.id,
        v.on,
        v.category,
        v.currency,
        parseExpense(v.amount, v.currency),
      ];
      const [made] = await ask(
        `INSERT INTO vehicle_expenses(vehicle_id,id,paid_on,category,currency,amount)
 SELECT id,$3,$4,$5,$6,$7 FROM (${owner} FOR UPDATE) car
 ON CONFLICT(vehicle_id,id) DO NOTHING RETURNING id`,
        args,
      );
      if (made) return made;
      const [same] = await ask(
        `SELECT e.id FROM vehicle_expenses e JOIN (${owner}) car ON car.id=e.vehicle_id
 WHERE e.id=$3 AND e.paid_on=$4 AND e.category=$5 AND e.currency=$6 AND e.amount=$7`,
        args,
      );
      if (!same) throw missing();
      return same;
    },
    async removeExpense(ctx, id, expense) {
      const [gone] = await ask(
        `DELETE FROM vehicle_expenses WHERE vehicle_id IN (${owner}) AND id=$3 RETURNING id`,
        [mustBe(id), ctx.accountId, mustBe(expense)],
      );
      if (!gone) throw missing();
      return { removed: true };
    },
  };
}
