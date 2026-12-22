import { randomUUID } from 'node:crypto';
import { ServiceError } from './vehicle-service.mjs';
import { engines } from '../../../packages/domain/src/engine.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function owner(ctx) {
  if (!ctx || ctx.status !== 'active' || typeof ctx.accountId !== 'string' || !uuid.test(ctx.accountId))
    throw new ServiceError('UNAUTHENTICATED', 401);
  return ctx.accountId;
}
export function createGarageService(repository) {
  return {
    async list(ctx) {
      return repository.listOwned(owner(ctx));
    },
    async register(ctx, input) {
      const ownerId = owner(ctx);
      if (
        !input ||
        typeof input !== 'object' ||
        Array.isArray(input) ||
        Object.keys(input).some(k => !['variantId', 'nickname', 'engine'].includes(k)) ||
        typeof input.variantId !== 'string' ||
        !uuid.test(input.variantId)
      )
        throw new ServiceError('INVALID_VEHICLE', 400);
      const nickname = input.nickname ?? null;
      if (
        nickname !== null &&
        (typeof nickname !== 'string' || nickname.trim().length < 1 || nickname.trim().length > 80)
      )
        throw new ServiceError('INVALID_NICKNAME', 400);
      const engine = input.engine ?? null;
      if (engine !== null && !engines.includes(engine)) throw new ServiceError('INVALID_ENGINE', 400);
      const row = await repository.insertOwned({
        id: randomUUID(),
        ownerId,
        variantId: input.variantId,
        nickname: nickname?.trim() ?? null,
        engine,
      });
      if (!row) throw new ServiceError('UNKNOWN_VARIANT', 422);
      return row;
    },
  };
}
