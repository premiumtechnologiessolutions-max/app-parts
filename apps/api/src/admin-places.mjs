import { ServiceError } from './vehicle-service.mjs';
import { checkPlace } from '../../../packages/domain/src/services.mjs';

const fields = `p.id,p.kinds,p.name,p.governorate,p.area,p.phone,p.comes,p.always,p.state,p.checked_at AS "checkedAt",p.created_at AS "createdAt",
 (SELECT count(*)::int FROM place_reports r WHERE r.place_id=p.id AND r.reason='wrong_number') AS "wrongNumber",
 (SELECT count(*)::int FROM place_reports r WHERE r.place_id=p.id AND r.reason='closed') AS closed`;
/** What waits: a suggestion nobody has called, or a listed place that someone says is wrong. */
export const placesWaiting = `(p.state='suggested' OR (p.state='listed' AND EXISTS(SELECT 1 FROM place_reports r WHERE r.place_id=p.id)))`;

/** The directory from the admin's side. Who suggested or reported a place is never shown. */
export const createAdminPlaces = ({ rows, guarded, change, valid, uuid }) => ({
  places: guarded(() =>
    rows(
      `SELECT ${fields},${placesWaiting} AS waiting FROM service_places p WHERE p.state<>'hidden' ORDER BY ${placesWaiting} DESC,p.checked_at NULLS FIRST,p.created_at,p.id LIMIT 500`,
    ),
  ),
  place: guarded(async (_, id) => {
    const [place] = await rows(
      `SELECT ${fields},${placesWaiting} AS waiting FROM service_places p WHERE p.id=$1`,
      [uuid(id)],
    );
    if (!place) throw new ServiceError('NOT_FOUND', 404);
    return place;
  }),
  savePlace: guarded(async (ctx, id, input) => {
    if (id !== null) uuid(id);
    const v = valid(checkPlace(input ?? {}));
    const r = await change('SELECT save_place($1,$2,$3,$4,$5,$6,$7,$8,$9) AS id', [
      ctx.accountId,
      id,
      v.kinds,
      v.placeName,
      v.governorate,
      v.area,
      v.phone,
      v.comes,
      v.always,
    ]);
    return { id: r.id };
  }),
  hidePlace: guarded(async (ctx, id) => {
    await change('SELECT hide_place($1,$2)', [ctx.accountId, uuid(id)]);
    return { id };
  }),
});
