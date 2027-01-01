import { ServiceError } from './service-error.mjs';
import { readJson } from './json-body.mjs';

/**
 * Small route table. Each entry is {method, path, auth, status, handle}.
 * `:name` segments become params. Handlers return the `data` payload, or
 * {headers, data} through `withHeaders` when a response header is needed.
 *
 * `limit` counts per account on signed-in routes and per address elsewhere: Lebanese mobile networks put
 * many customers behind one address, so one person must not use up another's turn. `limitBy: 'address'`
 * keeps the stricter count, and `guard` lets a handler charge a limit only once the input is worth it.
 */
export const withHeaders = (headers, data) => ({ [Symbol.for('headers')]: headers, data });

/** A reply that is a file of its own instead of data. */
export const asFile = (type, text) => ({ [Symbol.for('file')]: { type, text } });

const flood = { name: 'flood', perMinute: 1200 };
const extra = { 413: { Connection: 'close' }, 429: { 'Retry-After': '60' } };

export function createRoutes({ authenticate, limit = (_req, _rule, _who) => true, routes }) {
  const table = routes.map(r => ({
    ...r,
    pattern: new RegExp('^' + r.path.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'),
  }));
  return async req => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const hits = table.map(r => [r, r.pattern.exec(url.pathname)]).filter(h => h[1]);
    if (!hits.length) return null;
    const fail = (status, code, headers, fields) => ({
      status,
      headers,
      body: { error: { code, ...(fields && { fields }) } },
    });
    const hit = hits.find(h => h[0].method === req.method);
    if (!hit) return fail(405, 'METHOD_NOT_ALLOWED', { Allow: hits.map(h => h[0].method).join(', ') });
    const [route, match] = hit;
    try {
      const guard = (rule, who) => {
        if (!limit(req, rule, who)) throw new ServiceError('SLOW_DOWN', 429);
      };
      const byAccount = route.auth !== false && route.limitBy !== 'address';
      guard(byAccount || !route.limit ? flood : route.limit);
      const ctx = route.auth === false ? null : await authenticate(req);
      if (route.auth !== false && !ctx) throw new ServiceError('UNAUTHENTICATED', 401);
      if (byAccount && route.limit) guard(route.limit, ctx.accountId);
      const body =
        ['POST', 'PUT', 'PATCH'].includes(req.method) && route.body !== false
          ? await readJson(req, route.maxBytes)
          : undefined;
      const out = await route.handle({
        ctx,
        req,
        params: { ...match.groups },
        query: url.searchParams,
        body,
        guard,
      });
      const file = out?.[Symbol.for('file')];
      if (file) return { status: 200, headers: { 'Content-Type': file.type }, text: file.text };
      const headers = out?.[Symbol.for('headers')];
      return { status: route.status ?? 200, headers, body: { data: (headers ? out.data : out) ?? null } };
    } catch (e) {
      if (e instanceof ServiceError) return fail(e.status, e.code, extra[e.status], e.fields);
      throw e;
    }
  };
}
