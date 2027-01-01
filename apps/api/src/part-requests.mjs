import { requestReference } from '../../../packages/domain/src/request.mjs';
import { kinds } from '../../../packages/domain/src/taxonomy.mjs';
import { isUuid } from './shop.mjs';
import { ServiceError } from './service-error.mjs';

function valid(ok) {
  if (!ok) throw new ServiceError('INVALID_REQUEST', 422);
}
function found(ok) {
  if (!ok) throw new ServiceError('NOT_FOUND', 404);
}
export function normalizeReference(value) {
  const ref = requestReference(value);
  valid(ref !== null);
  return ref;
}
const requestFields = `r.id,r.kind,r.reference,r.opened_at AS opened,v.make,v.model,v.model_year AS year,v.engine_code AS engine,v.profile->>'chassis' AS chassis,v.profile->>'trim' AS trim`;
const tickets = `part_requests r JOIN vehicles c ON c.id=r.vehicle_id JOIN vehicle_variants v ON v.id=c.variant_id`;
const open = `r.closed_at IS NULL AND r.opened_at>now()-interval '30 days' AND c.archived_at IS NULL`;
const joins = `JOIN parts p ON p.id=o.part_id JOIN organizations s ON s.id=o.organization_id JOIN manufacturers b ON b.id=p.manufacturer_id`;
const mine = `SELECT ${requestFields},c.id AS car, (${open}) AS active,
 (SELECT coalesce(jsonb_agg(response),'[]') FROM (
 SELECT o.id,o.part_id AS part,s.name AS supplier,a.quoted_minor::int AS quoted, o.version<>a.version AS changed,eligible.unit_minor::int AS price
 FROM request_replies a JOIN supplier_offers o ON o.id=a.offer_id ${joins} LEFT JOIN request_candidates eligible USING(request_id,offer_id) WHERE a.request_id=r.id ORDER BY a.replied_at DESC,o.id
 ) response) AS replies
 FROM ${tickets} WHERE c.owner_id=$1 AND c.archived_at IS NULL ORDER BY active DESC,r.opened_at DESC,r.id LIMIT 41 OFFSET $2`;
const queue = `SELECT ${requestFields},
 (SELECT coalesce(jsonb_agg(choice),'[]') FROM (
 SELECT o.id,o.version,o.condition,o.unit_minor::int AS price,s.name AS supplier,b.name AS brand,CASE WHEN p.numbered THEN p.part_number END AS reference,
 EXISTS(SELECT 1 FROM request_replies a WHERE a.offer_id=o.id AND a.request_id=r.id) AS replied
 FROM memberships m JOIN supplier_offers o ON o.organization_id=m.organization_id ${joins}
 JOIN request_candidates eligible ON eligible.offer_id=o.id AND eligible.request_id=r.id WHERE m.role='supplier' AND m.account_id=$1
 ORDER BY o.unit_minor,o.id LIMIT 50
 ) choice) AS offers
 FROM ${tickets} WHERE c.owner_id<>$1 AND ${open} ORDER BY r.opened_at DESC,r.id LIMIT 41 OFFSET $2`;
const safe = fn => async args => {
  try {
    return await fn(args, args.ctx.accountId);
  } catch (e) {
    if (['P0002', '42501'].includes(e.code)) found(false);
    if (['54000', '23505'].includes(e.code)) throw new ServiceError('REQUEST_LIMIT', 409);
    throw e;
  }
};
export function requestRoutes(db, browse, scarce) {
  const driver = '/v1/me/requests',
    supplier = '/v1/supplier/requests';
  return [
    ...[driver, supplier].map(path => ({
      method: 'GET',
      path,
      limit: browse,
      handle: safe(async ({ query }, actor) => {
        const page = Number(query.get('page') ?? 1);
        valid(Number.isInteger(page) && page > 0 && page <= 10000);
        if (path === supplier)
          found(
            (
              await db.query(
                "SELECT 1 FROM memberships m JOIN organizations s ON s.id=m.organization_id WHERE m.account_id=$1 AND m.role='supplier' AND s.status='active' LIMIT 1",
                [actor],
              )
            ).rowCount,
          );
        const result = await db.query(path === driver ? mine : queue, [actor, (page - 1) * 40]);
        const items = result.rows.slice(0, 40);
        // Older clients could store an international phone prefix. Never echo those references in the shared queue.
        if (path === supplier)
          for (const item of items) if (requestReference(item.reference) === null) item.reference = '';
        return { items, more: result.rows.length > 40, page };
      }),
    })),
    {
      method: 'POST',
      path: driver,
      limit: scarce,
      handle: safe(async ({ body }, actor) => {
        valid(
          isUuid(body?.car) &&
            typeof body.kind === 'string' &&
            Object.hasOwn(kinds, body.kind) &&
            Object.keys(body).every(k => ['car', 'kind', 'reference'].includes(k)),
        );
        return (
          await db.query('SELECT request_part($1,$2,$3,$4) AS id', [
            actor,
            body.car,
            body.kind,
            normalizeReference(body.reference ?? ''),
          ])
        ).rows[0];
      }),
    },
    {
      method: 'DELETE',
      path: driver + '/:id',
      limit: scarce,
      handle: safe(async ({ params }, actor) => {
        found(isUuid(params.id));
        found(
          (
            await db.query(
              'UPDATE part_requests r SET closed_at=now() FROM vehicles c WHERE c.id=r.vehicle_id AND c.owner_id=$1 AND r.id=$2 AND r.closed_at IS NULL RETURNING r.id',
              [actor, params.id],
            )
          ).rowCount,
        );
        return { closed: true };
      }),
    },
    {
      method: 'POST',
      path: supplier + '/:id',
      limit: scarce,
      handle: safe(async ({ params, body }, actor) => {
        valid(
          isUuid(params.id) &&
            isUuid(body?.offer) &&
            Number.isInteger(body.version) &&
            body.version >= 0 &&
            body.version < 2147483647 &&
            Object.keys(body).length === 2,
        );
        return (
          await db.query('SELECT answer_request($1,$2,$3,$4) AS id', [
            actor,
            params.id,
            body.offer,
            body.version,
          ])
        ).rows[0];
      }),
    },
  ];
}
