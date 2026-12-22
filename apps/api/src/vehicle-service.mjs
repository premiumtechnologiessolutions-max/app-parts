import { canAccess } from '../../../packages/domain/src/access.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class ServiceError extends Error {
  /** `fields` maps each input that is wrong to its own code, so a form can show them all at once. */
  constructor(code, status, fields) {
    super(code);
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}
export function createVehicleService(repository) {
  return {
    async get(ctx, id) {
      if (!ctx || ctx.status !== 'active' || !ctx.accountId) throw new ServiceError('UNAUTHENTICATED', 401);
      if (typeof id !== 'string' || !uuid.test(id)) throw new ServiceError('INVALID_ID', 400);
      const vehicle = await repository.findOwned(id, ctx.accountId);
      if (!vehicle || !canAccess(ctx, 'vehicle:read', vehicle)) throw new ServiceError('NOT_FOUND', 404);
      return { id: vehicle.id, variantId: vehicle.variantId, nickname: vehicle.nickname };
    },
  };
}
