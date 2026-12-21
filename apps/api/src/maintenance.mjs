import { randomUUID } from 'node:crypto';
import { ServiceError } from './vehicle-service.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createMaintenanceService(client) {
  function scope(ctx, id) {
    if (ctx?.status !== 'active' || typeof ctx.accountId !== 'string' || !uuid.test(ctx.accountId))
      throw new ServiceError('UNAUTHENTICATED', 401);
    if (typeof id !== 'string' || !uuid.test(id)) throw new ServiceError('INVALID_ID', 400);
    return ctx.accountId;
  }
  return {
    async list(ctx, id) {
      const owner = scope(ctx, id);
      const r = await client.query(
        "SELECT v.id, COALESCE((SELECT jsonb_agg(t ORDER BY t.performed_at DESC,t.id DESC) FROM (SELECT m.id,m.performed_at,m.category,m.description,m.odometer_km FROM maintenance_records m WHERE m.vehicle_id=v.id ORDER BY m.performed_at DESC,m.id DESC LIMIT 100) t),'[]'::jsonb) AS records FROM vehicles v WHERE v.id=$1 AND v.owner_id=$2",
        [id, owner],
      );
      if (!r.rows[0]) throw new ServiceError('NOT_FOUND', 404);
      return r.rows[0].records;
    },
    async add(ctx, id, input) {
      const owner = scope(ctx, id);
      if (
        !input ||
        typeof input !== 'object' ||
        Array.isArray(input) ||
        Object.keys(input).some(k => !['category', 'description', 'performedAt', 'odometerKm'].includes(k))
      )
        throw new ServiceError('INVALID_RECORD', 400);
      const { category, description, performedAt, odometerKm = null } = input;
      if (
        typeof category !== 'string' ||
        !category.trim() ||
        category.trim().length > 80 ||
        typeof description !== 'string' ||
        !description.trim() ||
        description.trim().length > 2000 ||
        typeof performedAt !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(performedAt) ||
        !Number.isFinite(Date.parse(performedAt)) ||
        Date.parse(performedAt) > Date.now() ||
        (odometerKm !== null && (!Number.isInteger(odometerKm) || odometerKm < 0 || odometerKm > 2147483647))
      )
        throw new ServiceError('INVALID_RECORD', 400);
      const r = await client.query(
        'INSERT INTO maintenance_records(id,vehicle_id,performed_at,category,description,odometer_km) SELECT $1,v.id,$4,$5,$6,$7 FROM vehicles v WHERE v.id=$2 AND v.owner_id=$3 RETURNING id,performed_at,category,description,odometer_km',
        [
          randomUUID(),
          id,
          owner,
          new Date(performedAt).toISOString(),
          category.trim(),
          description.trim(),
          odometerKm,
        ],
      );
      if (!r.rows[0]) throw new ServiceError('NOT_FOUND', 404);
      return r.rows[0];
    },
  };
}
