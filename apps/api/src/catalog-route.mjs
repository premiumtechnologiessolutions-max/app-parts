import { ServiceError } from './vehicle-service.mjs';
export function createCatalogRoute({ client }) {
  return async req => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/v1/catalog/vehicles') return null;
    if (req.method !== 'GET')
      return { status: 405, headers: { Allow: 'GET' }, body: { error: { code: 'METHOD_NOT_ALLOWED' } } };
    try {
      const p = url.searchParams;
      for (const k of p.keys())
        if (!['make', 'model', 'year', 'after', 'limit'].includes(k) || p.getAll(k).length !== 1)
          throw new ServiceError('INVALID_FILTER', 400);
      const make = p.get('make'),
        model = p.get('model'),
        year = p.get('year'),
        after = p.get('after'),
        limit = p.get('limit') ?? '30';
      if (
        [make, model].some(v => v !== null && (!v.trim() || v.length > 80)) ||
        (year !== null && (!/^\d{4}$/.test(year) || Number(year) < 1886 || Number(year) > 2200)) ||
        !/^\d{1,2}$/.test(limit) ||
        Number(limit) < 1 ||
        Number(limit) > 50 ||
        (after !== null && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(after))
      )
        throw new ServiceError('INVALID_FILTER', 400);
      const r = await client.query(
        'SELECT id,make,model,model_year AS year,engine_code AS "engineCode",market FROM vehicle_variants WHERE ($1::text IS NULL OR lower(make)=lower($1)) AND ($2::text IS NULL OR lower(model)=lower($2)) AND ($3::integer IS NULL OR model_year=$3) AND ($4::uuid IS NULL OR id>$4) ORDER BY id LIMIT $5',
        [
          make?.trim() ?? null,
          model?.trim() ?? null,
          year === null ? null : Number(year),
          after,
          Number(limit) + 1,
        ],
      );
      const data = r.rows.slice(0, Number(limit));
      return {
        status: 200,
        body: { data, nextCursor: r.rows.length > Number(limit) ? data.at(-1).id : null },
      };
    } catch (e) {
      if (e instanceof ServiceError) return { status: e.status, body: { error: { code: e.code } } };
      throw e;
    }
  };
}
