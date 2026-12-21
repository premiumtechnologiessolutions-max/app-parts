import { canAccess } from '../../../packages/domain/src/access.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class ServiceError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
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
