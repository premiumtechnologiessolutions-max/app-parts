import { ServiceError } from './vehicle-service.mjs';
import { readJson } from './json-body.mjs';
export function createGarageRoute({ authenticate, garage }) {
  return async req => {
    if (req.url !== '/v1/vehicles') return null;
    if (!['GET', 'POST'].includes(req.method))
      return {
        status: 405,
        headers: { Allow: 'GET, POST' },
        body: { error: { code: 'METHOD_NOT_ALLOWED' } },
      };
    try {
      const ctx = await authenticate(req.headers.authorization, req);
      if (!ctx) throw new ServiceError('UNAUTHENTICATED', 401);
      if (req.method === 'GET') return { status: 200, body: { data: await garage.list(ctx) } };
      return { status: 201, body: { data: await garage.register(ctx, await readJson(req)) } };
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
