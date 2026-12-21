import { ServiceError } from './vehicle-service.mjs';
import { readJson } from './json-body.mjs';
export function createSupplierRoute({ authenticate, supplier }) {
  return async req => {
    const m = /^\/v1\/organizations\/([^/?]+)\/offers$/.exec(req.url ?? '');
    if (!m) return null;
    if (req.method !== 'POST')
      return { status: 405, headers: { Allow: 'POST' }, body: { error: { code: 'METHOD_NOT_ALLOWED' } } };
    try {
      const ctx = await authenticate(req.headers.authorization);
      if (!ctx) throw new ServiceError('UNAUTHENTICATED', 401);
      return { status: 201, body: { data: await supplier.createDraft(ctx, m[1], await readJson(req)) } };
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
