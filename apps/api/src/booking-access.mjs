import { isUuid } from './shop.mjs';
import { isDay } from '../../../packages/domain/src/car-book.mjs';
import { ServiceError } from './service-error.mjs';

const directory = `SELECT p.id,p.state,p.kinds,p.checked_at::text AS stamp,
 m.id AS mandate,s.name AS company,((m.expires_at-interval '1 microsecond') AT TIME ZONE 'Asia/Beirut')::date::text AS expiry,
 (m.expires_at>now() AND m.approved_at<=now() AND m.listing_checked_at=p.checked_at AND p.state='listed' AND s.status='active') AS enabled,
 (SELECT count(*)::int FROM service_visits v WHERE v.mandate_id=m.id AND v.starts_at>now() AND v.state IN ('accepted','requested')) AS upcoming
 FROM service_places p LEFT JOIN service_mandates m ON m.place_id=p.id AND m.revoked_at IS NULL
 LEFT JOIN organizations s ON s.id=m.organization_id WHERE p.id=$1`;
export function bookingAccess(db, guard, browse, write) {
  const path = '/v1/admin/operations/booking/:id';
  const idOf = params => {
    if (!isUuid(params.id)) throw new ServiceError('NOT_FOUND', 404);
    return params.id;
  };
  return [
    {
      method: 'GET',
      path,
      limit: browse,
      handle: guard(db, async ({ params }) => {
        const {
          rows: [place],
        } = await db.query(directory, [idOf(params)]);
        if (!place) throw new ServiceError('NOT_FOUND', 404);
        if (place.mandate || place.state !== 'listed' || !place.stamp || !place.kinds.some(k => k !== 'tow'))
          return place;
        return {
          ...place,
          companies: (
            await db.query("SELECT id,name FROM organizations WHERE status='active' ORDER BY name,id")
          ).rows,
        };
      }),
    },
    {
      method: 'POST',
      path,
      limit: write,
      handle: guard(db, async ({ params, body }, actor) => {
        const id = idOf(params);
        if (isUuid(body?.revoke) && Object.keys(body).length === 1)
          return (await db.query('SELECT owner_end_booking($1,$2,$3) AS id', [actor, id, body.revoke]))
            .rows[0];
        if (
          !isUuid(body?.company) ||
          typeof body.until !== 'string' ||
          !isDay(body.until) ||
          !/^20\d\d-/.test(body.until) ||
          typeof body.proof !== 'string' ||
          !/^[a-zA-Z0-9][a-zA-Z0-9_./-]{2,99}$/.test(body.proof) ||
          typeof body.stamp !== 'string' ||
          body.stamp.length > 50 ||
          !Number.isFinite(Date.parse(body.stamp)) ||
          Object.keys(body).length !== 4
        )
          throw new ServiceError('INVALID_ENTRY', 422);
        const result = await db.query('SELECT owner_booking_access($1,$2,$3,$4,$5,$6) AS id', [
          actor,
          id,
          body.company,
          body.stamp,
          body.until,
          body.proof,
        ]);
        return result.rows[0];
      }),
    },
  ];
}
