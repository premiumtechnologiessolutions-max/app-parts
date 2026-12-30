import { openingPageSize, openings } from './visits.mjs';
import { ServiceError } from './service-error.mjs';
import { isUuid } from './shop.mjs';
import { governorates } from '../../../packages/domain/src/contact.mjs';
import { checkPerson, checkPlace, isService, reportReasons } from '../../../packages/domain/src/services.mjs';

const PAGE = 60,
  PEOPLE = 20;
const first = errors => {
  const [code] = Object.values(errors);
  if (code) throw new ServiceError(code, 422, errors);
};

/** The directory of services, and the driver's own people beside it. */
export function createPlaces(client) {
  return {
    /** Only places an admin has called. The ones that come to the car, then the ones open day and night, lead. */
    async list(query) {
      const kind = query.get('kind') || null,
        governorate = query.get('governorate') || null,
        requestedPage = query.get('page') ?? '1';
      if (
        (kind && !isService(kind)) ||
        (governorate && !governorates.includes(governorate)) ||
        !/^[1-9]\d{0,4}$/.test(requestedPage)
      )
        throw new ServiceError('INVALID_FILTER', 400);
      const page = Number(requestedPage);
      const [found, kinds] = await Promise.all([
        client.query(
          `SELECT ${openings}, id,kinds,name,governorate,area,phone,comes,always,to_char(checked_at AT TIME ZONE 'Asia/Beirut','YYYY-MM-DD') AS "checkedOn"
           FROM service_places WHERE state='listed' AND ($1::text IS NULL OR $1=ANY(kinds)) AND ($2::text IS NULL OR governorate=$2)
           ORDER BY comes DESC,always DESC,checked_at DESC,id LIMIT ${PAGE + 1} OFFSET $3`,
          [kind, governorate, (page - 1) * PAGE],
        ),
        client.query(
          `SELECT k AS kind,count(*)::int AS n FROM service_places,unnest(kinds) k WHERE state='listed' AND ($1::text IS NULL OR governorate=$1) GROUP BY k`,
          [governorate],
        ),
      ]);
      return {
        places: found.rows.slice(0, PAGE).map(({ openings, ...p }) => ({
          ...p,
          openings: openings.slice(0, openingPageSize),
          moreOpenings: openings.length > openingPageSize,
        })),
        kinds: Object.fromEntries(kinds.rows.map(r => [r.kind, r.n])),
        page,
        more: found.rows.length > PAGE,
      };
    },
    async suggest(ctx, input) {
      const { value: v, errors } = checkPlace(input ?? {});
      first(errors);
      try {
        await client.query('SELECT suggest_place($1,$2,$3,$4,$5,$6,$7,$8)', [
          ctx.accountId,
          v.kinds,
          v.placeName,
          v.governorate,
          v.area,
          v.phone,
          v.comes,
          v.always,
        ]);
      } catch (e) {
        if (e.code === '54000') throw new ServiceError('ENOUGH_SUGGESTIONS', 409);
        throw e;
      }
      return { suggested: true };
    },
    async report(ctx, id, input) {
      if (!isUuid(id) || !reportReasons.includes(input?.reason)) throw new ServiceError('NOT_FOUND', 404);
      const r = await client.query(
        `INSERT INTO place_reports(place_id,account_id,reason) SELECT id,$2,$3 FROM service_places WHERE id=$1 AND state='listed'
         ON CONFLICT(place_id,account_id) DO UPDATE SET reason=excluded.reason RETURNING place_id`,
        [id, ctx.accountId, input.reason],
      );
      if (!r.rows[0]) throw new ServiceError('NOT_FOUND', 404);
      return { reported: true };
    },
    async people(ctx) {
      const r = await client.query(
        'SELECT id,kind,name,phone FROM my_contacts WHERE owner_id=$1 ORDER BY created_at DESC,id',
        [ctx.accountId],
      );
      return r.rows;
    },
    async keepPerson(ctx, input) {
      const { value: v, errors } = checkPerson(input ?? {});
      first(errors);
      const r = await client.query(
        `INSERT INTO my_contacts(owner_id,kind,name,phone) SELECT $1,$2,$3,$4
         WHERE EXISTS(SELECT 1 FROM my_contacts WHERE owner_id=$1 AND phone=$4) OR (SELECT count(*) FROM my_contacts WHERE owner_id=$1)<${PEOPLE}
         ON CONFLICT(owner_id,phone) DO UPDATE SET kind=excluded.kind,name=excluded.name RETURNING id`,
        [ctx.accountId, v.kind, v.personName, v.phone],
      );
      if (!r.rows[0]) throw new ServiceError('ENOUGH_PEOPLE', 409);
      return r.rows[0];
    },
    async dropPerson(ctx, id) {
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      const r = await client.query('DELETE FROM my_contacts WHERE id=$1 AND owner_id=$2 RETURNING id', [
        id,
        ctx.accountId,
      ]);
      if (!r.rows[0]) throw new ServiceError('NOT_FOUND', 404);
      return r.rows[0];
    },
  };
}
