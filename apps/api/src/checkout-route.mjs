import { ServiceError } from './vehicle-service.mjs';
import { readJson } from './json-body.mjs';
export function createCheckoutRoute({ authenticate, checkout }) {
  return async req => {
    if (req.url !== '/v1/checkout') return null;
    if (req.method !== 'POST')
      return { status: 405, headers: { Allow: 'POST' }, body: { error: { code: 'METHOD_NOT_ALLOWED' } } };
    try {
      const ctx = await authenticate(req.headers.authorization);
      if (!ctx) throw new ServiceError('UNAUTHENTICATED', 401);
      return { status: 200, body: { data: await checkout(ctx, await readJson(req)) } };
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
