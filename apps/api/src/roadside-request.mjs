import { randomUUID } from 'node:crypto';
import { ServiceError } from './service-error.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createRoadsideRequest(client) {
  return async (ctx, input) => {
    if (ctx?.status !== 'active' || !uuid.test(ctx.accountId ?? ''))
      throw new ServiceError('unauthorized', 401);
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).some(
        k =>
          ![
            'requestKey',
            'vehicleId',
            'category',
            'description',
            'latitude',
            'longitude',
            'locationConsent',
          ].includes(k),
      ) ||
      !uuid.test(input.requestKey ?? '') ||
      (input.vehicleId != null && !uuid.test(input.vehicleId)) ||
      !['breakdown', 'battery', 'tire', 'lockout', 'tow', 'other'].includes(input.category) ||
      typeof input.description !== 'string' ||
      !input.description.trim() ||
      input.description.length > 2000 ||
      !Number.isFinite(input.latitude) ||
      Math.abs(input.latitude) > 90 ||
      !Number.isFinite(input.longitude) ||
      Math.abs(input.longitude) > 180 ||
      input.locationConsent !== true
    )
      throw new ServiceError('invalid_request', 422);
    const args = [
      randomUUID(),
      ctx.accountId,
      input.vehicleId ?? null,
      input.category,
      input.description.trim(),
      input.latitude.toFixed(6),
      input.longitude.toFixed(6),
      input.requestKey,
    ];
    const result = await client.query(
      'INSERT INTO roadside_requests(id,customer_id,vehicle_id,category,description,latitude,longitude,location_consent_at,request_key) SELECT $1,$2,$3,$4,$5,$6,$7,clock_timestamp(),$8 WHERE $3::uuid IS NULL OR EXISTS(SELECT 1 FROM vehicles WHERE id=$3 AND owner_id=$2) ON CONFLICT(customer_id,request_key) DO NOTHING RETURNING id,state',
      args,
    );
    if (result.rows.length) return result.rows[0];
    const existing = await client.query(
      'SELECT id,state FROM roadside_requests WHERE customer_id=$1 AND request_key=$2 AND vehicle_id IS NOT DISTINCT FROM $3::uuid AND category=$4 AND description=$5 AND latitude=$6::numeric AND longitude=$7::numeric',
      [ctx.accountId, input.requestKey, ...args.slice(2, 7)],
    );
    if (existing.rows.length) return existing.rows[0];
    throw new ServiceError('request_conflict', 409);
  };
}

export async function cancelRoadside(client, ctx, id) {
  if (typeof id !== 'string' || !uuid.test(id)) throw new ServiceError('NOT_FOUND', 404);
  // Only before anyone is assigned; later stages have their own release workflow.
  const r = await client.query(
    "UPDATE roadside_requests SET state='cancelled',version=version+1 WHERE id=$1 AND customer_id=$2 AND state='requested' RETURNING id,state",
    [id, ctx.accountId],
  );
  if (!r.rows[0]) throw new ServiceError('REQUEST_CONFLICT', 409);
  return r.rows[0];
}
