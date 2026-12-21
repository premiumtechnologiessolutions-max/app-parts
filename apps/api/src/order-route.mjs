import { ServiceError } from './vehicle-service.mjs';
export function createOrderRoute({ authenticate, read, cancel }) {
  return async req => {
    const m = /^\/v1\/orders\/([^/?]+)(\/cancel)?$/.exec(req.url ?? '');
    if (!m) return null;
    const method = m[2] ? 'POST' : 'GET';
    if (req.method !== method)
      return { status: 405, headers: { Allow: method }, body: { error: { code: 'METHOD_NOT_ALLOWED' } } };
    try {
      const ctx = await authenticate(req.headers.authorization);
      if (!ctx) throw new ServiceError('UNAUTHENTICATED', 401);
      return { status: 200, body: { data: await (m[2] ? cancel : read)(ctx, m[1]) } };
    } catch (e) {
      if (e instanceof ServiceError) return { status: e.status, body: { error: { code: e.code } } };
      throw e;
    }
  };
}
