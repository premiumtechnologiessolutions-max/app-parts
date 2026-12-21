import { ServiceError } from './vehicle-service.mjs';
import { readJson } from './json-body.mjs';

/**
 * Small route table. Each entry is {method, path, auth, status, handle}.
 * `:name` segments become params. Handlers return the `data` payload, or
 * {headers, data} through `withHeaders` when a response header is needed.
 */
export const withHeaders = (headers, data) => ({ [Symbol.for('headers')]: headers, data });

export function createRoutes({ authenticate, limit = () => true, routes }) {
  const table = routes.map(r => ({
    ...r,
    pattern: new RegExp('^' + r.path.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'),
  }));
  return async req => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const hits = table.map(r => [r, r.pattern.exec(url.pathname)]).filter(h => h[1]);
    if (!hits.length) return null;
    const fail = (status, code, headers) => ({ status, headers, body: { error: { code } } });
    const hit = hits.find(h => h[0].method === req.method);
    if (!hit) return fail(405, 'METHOD_NOT_ALLOWED', { Allow: hits.map(h => h[0].method).join(', ') });
    const [route, match] = hit;
    try {
      if (route.limit && !limit(req, route.limit)) return fail(429, 'SLOW_DOWN', { 'Retry-After': '60' });
      const ctx = route.auth === false ? null : await authenticate(req);
      if (route.auth !== false && !ctx) throw new ServiceError('UNAUTHENTICATED', 401);
      const body =
        ['POST', 'PUT', 'PATCH'].includes(req.method) && route.body !== false
          ? await readJson(req)
          : undefined;
      const out = await route.handle({
        ctx,
        req,
        params: { ...match.groups },
        query: url.searchParams,
        body,
      });
      const headers = out?.[Symbol.for('headers')];
      return { status: route.status ?? 200, headers, body: { data: headers ? out.data : out } };
    } catch (e) {
      if (e instanceof ServiceError)
        return fail(e.status, e.code, e.status === 413 ? { Connection: 'close' } : undefined);
      throw e;
    }
  };
}
