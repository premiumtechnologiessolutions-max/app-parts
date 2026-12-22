import { ServiceError } from './vehicle-service.mjs';
import { readJson } from './json-body.mjs';
export function createOfferRevisionRoute({ authenticate, revise }) {
  return async req => {
    const m = /^\/v1\/organizations\/([^/?]+)\/offers\/([^/?]+)\/revision$/.exec(req.url ?? '');
    if (!m) return null;
    if (req.method !== 'PATCH')
      return { status: 405, headers: { Allow: 'PATCH' }, body: { error: { code: 'METHOD_NOT_ALLOWED' } } };
    try {
      const ctx = await authenticate(req.headers.authorization);
      if (!ctx) throw new ServiceError('UNAUTHENTICATED', 401);
      return { status: 200, body: { data: await revise(ctx, m[1], m[2], await readJson(req)) } };
    } catch (e) {
      if (e instanceof ServiceError)
        return {
          status: e.status,
          headers: e.status === 413 ? { Connection: 'close' } : undefined,
          body: { error: { code: e.code } },
        };
      throw e;
    }
  };
}
