import { isDay } from '../../../packages/domain/src/car-book.mjs';
import { isService } from '../../../packages/domain/src/services.mjs';
import { isUuid } from './shop.mjs';
import { ServiceError } from './service-error.mjs';
const available = `p.state='listed' AND p.checked_at=m.listing_checked_at AND s.status='active'
 AND m.revoked_at IS NULL AND m.approved_at<=now() AND m.expires_at>now()`;
const directory = `service_mandates m JOIN service_places p ON p.id=m.place_id JOIN organizations s ON s.id=m.organization_id`;
const manager = `EXISTS(SELECT 1 FROM memberships u WHERE u.organization_id=m.organization_id AND u.account_id=$1 AND u.role='supplier')`;
const visible = `v.id,v.kind,v.starts_at AS "startsAt",CASE WHEN v.state IN ('requested','accepted','available') AND NOT (${available}) THEN 'unavailable' WHEN v.state='requested' AND v.starts_at<=now() THEN 'expired' ELSE v.state END AS state`;
export const openingPageSize = 8;
const openingFields = `v.id,v.kind,v.starts_at AS "startsAt"`;
const openingRows = `FROM service_visits v JOIN (${directory}) ON m.id=v.mandate_id
 WHERE ${available} AND v.state='available' AND v.starts_at>now() AND ($1::text IS NULL OR v.kind=$1)`;
const openingOrder = `ORDER BY v.starts_at,v.id LIMIT ${openingPageSize + 1}`;
export const openings = `(SELECT coalesce(jsonb_agg(opening ORDER BY opening."startsAt",opening.id),'[]') FROM (
 SELECT ${openingFields} ${openingRows} AND m.place_id=service_places.id ${openingOrder}) opening) AS openings`;
const invalid = () => new ServiceError('INVALID_VISIT', 422);
const conflict = () => new ServiceError('VISIT_CONFLICT', 409);
export function visits(db) {
  const write = async (sql, args) => {
    try {
      const { rows } = await db.query(sql, args);
      if (!rows.length) throw conflict();
      return rows[0];
    } catch (e) {
      if (['23505', '23514'].includes(e.code)) throw conflict();
      throw e;
    }
  };
  return {
    async openings(id, query) {
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      const kind = query.get('kind') || null,
        after = query.get('after') || null;
      if ((kind && !isService(kind)) || (after && !isUuid(after)))
        throw new ServiceError('INVALID_FILTER', 400);
      const { rows } = await db.query(
        `SELECT ${openingFields} ${openingRows} AND m.place_id=$2
 AND ($3::uuid IS NULL OR (v.starts_at,v.id)>(
   SELECT prior.starts_at,prior.id FROM service_visits prior JOIN service_mandates permit ON permit.id=prior.mandate_id
   WHERE prior.id=$3 AND permit.place_id=$2
 )) ${openingOrder}`,
        [kind, id, after],
      );
      return { openings: rows.slice(0, openingPageSize), more: rows.length > openingPageSize };
    },
    async mine(ctx) {
      return (
        await db.query(
          `SELECT ${visible},p.name,
 (v.state IN ('requested','accepted') AND v.starts_at>now() AND NOT (${available})) AS "canRelease",
 CASE WHEN ${available} THEN p.phone END AS phone
 FROM service_visits v JOIN (${directory}) ON m.id=v.mandate_id WHERE v.driver_id=$1
 ORDER BY (v.state IN ('requested','accepted') AND v.starts_at>now()) DESC,abs(extract(epoch FROM v.starts_at-now())) LIMIT 50`,
          [ctx.accountId],
        )
      ).rows;
    },
    async desk(ctx) {
      return (
        await db.query(
          `SELECT m.id,p.name,p.kinds,
 coalesce((SELECT jsonb_agg(item) FROM (SELECT ${visible} FROM service_visits v WHERE v.mandate_id=m.id
 AND v.state IN ('requested','accepted','available') AND (v.starts_at>now() OR v.state='accepted')
 ORDER BY (v.state='requested') DESC,(v.state='accepted') DESC,v.starts_at LIMIT 100) item),'[]') AS slots
 FROM ${directory} WHERE ${available} AND ${manager} AND p.kinds<>ARRAY['tow'] ORDER BY p.name`,
          [ctx.accountId],
        )
      ).rows;
    },
    publish(ctx, id, input) {
      if (
        !isUuid(id) ||
        !isDay(input?.day) ||
        input.day < '2000-01-01' ||
        !Number.isInteger(input?.hour) ||
        input.hour < 0 ||
        input.hour > 23 ||
        !isService(input.kind) ||
        input.kind === 'tow' ||
        Object.keys(input).length !== 3
      )
        throw invalid();
      return write(
        `INSERT INTO service_visits(mandate_id,kind,starts_at,changed_by)
 SELECT m.id,$3,at_time,$1 FROM ${directory}
 CROSS JOIN (SELECT ($4::date + make_interval(hours=>$5::int)) AT TIME ZONE 'Asia/Beirut' AS at_time) t
 WHERE m.id=$2 AND ${available} AND ${manager} AND $3=ANY(p.kinds)
 AND at_time>now() AND at_time<least(now()+interval '90 days',m.expires_at)
 AND (at_time AT TIME ZONE 'Asia/Beirut')=($4::date+make_interval(hours=>$5::int))
 RETURNING id,state`,
        [ctx.accountId, id, input.kind, input.day, input.hour],
      );
    },
    change(ctx, id, input, staff) {
      const state = input?.state;
      if (
        !isUuid(id) ||
        !(staff ? ['accepted', 'declined', 'cancelled', 'completed'] : ['requested', 'cancelled']).includes(
          state,
        ) ||
        Object.keys(input).length !== 1
      )
        throw invalid();
      const allowed = staff
        ? {
            accepted: ['requested'],
            declined: ['requested'],
            completed: ['accepted'],
            cancelled: ['available', 'accepted'],
          }
        : { requested: ['available'], cancelled: ['requested', 'accepted'] };
      return write(
        `UPDATE service_visits v SET state=$3,driver_id=CASE WHEN $3='requested' THEN $1 ELSE v.driver_id END,changed_by=$1,changed_at=now()
 FROM ${directory} WHERE v.id=$2 AND v.mandate_id=m.id AND v.state=ANY($4::text[])
 AND ${staff ? manager : state === 'requested' ? 'NOT ' + manager : 'v.driver_id=$1'}
 AND ${!staff && state === 'cancelled' ? 'true' : available}
 AND ${state === 'completed' ? 'v.starts_at<=now()' : state === 'cancelled' ? 'true' : 'v.starts_at>now()'} RETURNING v.id,v.state`,
        [ctx.accountId, id, state, allowed[state]],
      );
    },
  };
}
