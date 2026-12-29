import { parseDollars } from '../../../packages/domain/src/money.mjs';
import { isDay } from '../../../packages/domain/src/car-book.mjs';
import { isUuid } from './shop.mjs';
import { ServiceError } from './service-error.mjs';

function check(ok) {
  if (!ok) throw new ServiceError('INVALID_ENTRY', 422);
}
const period = `WITH dates AS (
 SELECT coalesce($1::date,(now() AT TIME ZONE 'Asia/Beirut')::date-29) AS first_day,
 coalesce($2::date,(now() AT TIME ZONE 'Asia/Beirut')::date) AS last_day
), report AS (
 SELECT b.order_id AS id,s.name AS supplier,b.revision,
 (b.delivered_at AT TIME ZONE 'Asia/Beirut')::date::text AS day,
 b.expected,b.received,b.refunded,b.outstanding,b.net
 FROM cod_balances b JOIN organizations s ON s.id=b.organization_id CROSS JOIN dates
 WHERE b.delivered_at >= (first_day::timestamp AT TIME ZONE 'Asia/Beirut')
 AND b.delivered_at < ((last_day+1)::timestamp AT TIME ZONE 'Asia/Beirut')
 AND (NOT $3::boolean OR b.outstanding>0)
 AND ($4='' OR strpos(lower(s.name),lower($4))>0 OR starts_with(b.order_id::text,lower($4)))
), page AS (
 SELECT id,supplier,revision,day,expected::text,received::text,refunded::text,outstanding::text,net::text
 FROM report ORDER BY day DESC,id LIMIT 12 OFFSET $5
)
SELECT first_day::text AS "from",last_day::text AS "to",
 (SELECT json_agg(page ORDER BY day DESC,id) FROM page) AS items,
 (SELECT count(*)::int FROM report) AS total,
 (SELECT json_build_object('expected',coalesce(sum(expected),0)::text,
 'received',coalesce(sum(received),0)::text,'refunded',coalesce(sum(refunded),0)::text,
 'outstanding',coalesce(sum(outstanding),0)::text,'net',coalesce(sum(net),0)::text) FROM report) AS sums
 FROM dates`;

const detail = `SELECT b.order_id AS id,s.name AS supplier,b.revision,
 (b.delivered_at AT TIME ZONE 'Asia/Beirut')::date::text AS day,
 b.expected::text,b.received::text,b.refunded::text,b.outstanding::text,b.net::text,
 o.buyer_id<>$2 AND NOT EXISTS(SELECT 1 FROM memberships WHERE account_id=$2 AND organization_id=s.id) AS editable,
 EXISTS(SELECT 1 FROM order_cases x JOIN case_steps t ON t.case_id=x.id
  WHERE x.order_id=b.order_id AND x.kind='return' AND t.stage='closed' AND t.outcome='resolved' AND t.actor_id<>$2) AS refundable,
 (SELECT json_agg(json_build_object('revision',r.revision,'kind',r.kind,'amount',r.amount::text,
 'proof',r.proof,'reverses',r.reverses,'at',r.recorded_at) ORDER BY r.revision DESC)
 FROM cod_receipts r WHERE r.order_id=b.order_id) AS entries
 FROM cod_balances b JOIN orders o ON o.id=b.order_id JOIN organizations s ON s.id=b.organization_id
 WHERE b.order_id=$1`;

export function reconciliation(db, guard, browse, write) {
  const base = '/v1/admin/operations/cash';
  const path = base + '/:id';
  const idOf = params => {
    if (!isUuid(params.id)) throw new ServiceError('NOT_FOUND', 404);
    return params.id;
  };
  return [
    {
      method: 'GET',
      path: base,
      limit: browse,
      handle: guard(db, async ({ query }) => {
        const from = query.get('from'),
          to = query.get('to'),
          q = (query.get('q') ?? '').trim(),
          page = Number(query.get('page') ?? 1);
        check(
          Number.isInteger(page) &&
            page >= 1 &&
            page <= 100000 &&
            q.length <= 80 &&
            !/[\p{Cc}\p{Cf}]/u.test(q),
        );
        check(
          (from === null && to === null) ||
            (from &&
              to &&
              /^20\d\d-/.test(from) &&
              /^20\d\d-/.test(to) &&
              isDay(from) &&
              isDay(to) &&
              to >= from &&
              Date.parse(to) - Date.parse(from) <= 365 * 86400000),
        );
        const open = query.get('open') === '1';
        const {
          rows: [r],
        } = await db.query(period, [from, to, open, q, (page - 1) * 12]);
        return { ...r, items: r.items ?? [], page, q, open };
      }),
    },
    {
      method: 'GET',
      path,
      limit: browse,
      handle: guard(db, async ({ params }, actor) => {
        const {
          rows: [r],
        } = await db.query(detail, [idOf(params), actor]);
        if (!r) throw new ServiceError('NOT_FOUND', 404);
        return { ...r, entries: r.entries ?? [] };
      }),
    },
    {
      method: 'POST',
      path,
      limit: write,
      handle: guard(db, async ({ params, body: v }, actor) => {
        const id = idOf(params);
        check(
          v &&
            typeof v === 'object' &&
            Object.keys(v).every(k => ['revision', 'amount', 'kind', 'proof', 'reverses'].includes(k)),
        );
        check(
          Number.isInteger(v.revision) &&
            v.revision >= 0 &&
            v.revision < 2147483647 &&
            ['receipt', 'refund'].includes(v.kind),
        );
        check(
          v.reverses === undefined ||
            (Number.isInteger(v.reverses) && v.reverses >= 1 && v.reverses <= v.revision),
        );
        check(typeof v.proof === 'string' && /^[A-Za-z][A-Za-z0-9_./-]{2,63}$/.test(v.proof));
        const cents = parseDollars(v.amount);
        check(cents > 0);
        return (
          await db.query(
            `INSERT INTO cod_receipts(order_id,revision,kind,amount,proof,reverses,actor_id)
 VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING revision`,
            [id, v.revision + 1, v.kind, cents, v.proof.toUpperCase(), v.reverses ?? null, actor],
          )
        ).rows[0];
      }),
    },
  ];
}
