import { ServiceError } from './vehicle-service.mjs';
import { readJson } from './json-body.mjs';
export function createMaintenanceRoute({ authenticate, maintenance }) {
  return async req => {
    const m = /^\/v1\/vehicles\/([^/?]+)\/maintenance$/.exec(req.url ?? '');
    if (!m) return null;
    if (!['GET', 'POST'].includes(req.method))
      return {
        status: 405,
        headers: { Allow: 'GET, POST' },
        body: { error: { code: 'METHOD_NOT_ALLOWED' } },
      };
    try {
      const ctx = await authenticate(req.headers.authorization, req);
      if (!ctx) throw new ServiceError('UNAUTHENTICATED', 401);
      return req.method === 'GET'
        ? { status: 200, body: { data: await maintenance.list(ctx, m[1]) } }
        : { status: 201, body: { data: await maintenance.add(ctx, m[1], await readJson(req)) } };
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
