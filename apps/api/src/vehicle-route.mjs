import { ServiceError } from './vehicle-service.mjs';
export function createVehicleRoute({ authenticate, vehicles }) {
  return async function route(req) {
    const match = /^\/v1\/vehicles\/([^/?]+)$/.exec(req.url ?? '');
    if (!match) return null;
    if (req.method !== 'GET')
      return { status: 405, headers: { Allow: 'GET' }, body: { error: { code: 'METHOD_NOT_ALLOWED' } } };
    try {
      const ctx = await authenticate(req.headers.authorization);
      if (!ctx) throw new ServiceError('UNAUTHENTICATED', 401);
      return { status: 200, body: { data: await vehicles.get(ctx, match[1]) } };
    } catch (e) {
      if (e instanceof ServiceError) return { status: e.status, body: { error: { code: e.code } } };
      throw e;
    }
  };
}
