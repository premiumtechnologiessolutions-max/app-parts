import { resolveFitment } from '../../../packages/domain/src/fitment.mjs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createPartsRoute({ client }) {
  return async req => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/v1/catalog/parts') return null;
    const error = (status, code) => ({ status, body: { error: { code } } });
    if (req.method !== 'GET') return { ...error(405, 'METHOD_NOT_ALLOWED'), headers: { Allow: 'GET' } };
    const p = url.searchParams;
    for (const k of p.keys())
      if (!['q', 'variant', 'after', 'limit'].includes(k) || p.getAll(k).length !== 1)
        return error(400, 'INVALID_FILTER');
    const q = p.get('q')?.trim(),
      variant = p.get('variant'),
      after = p.get('after'),
      limit = p.get('limit') ?? '20';
    if (
      !q ||
      q.length > 80 ||
      (variant !== null && !uuid.test(variant)) ||
      (after !== null && !uuid.test(after)) ||
      !/^\d{1,2}$/.test(limit) ||
      Number(limit) < 1 ||
      Number(limit) > 50
    )
      return error(400, 'INVALID_FILTER');
    const r = await client.query(
      'SELECT p.id,p.part_number AS "partNumber",p.description,m.name AS manufacturer FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id WHERE (strpos(lower(p.part_number),lower($1))>0 OR strpos(lower(p.description),lower($1))>0) AND ($2::uuid IS NULL OR p.id>$2) ORDER BY p.id LIMIT $3',
      [q, after, Number(limit) + 1],
    );
    const data = r.rows.slice(0, Number(limit));
    if (variant && data.length) {
      const e = await client.query(
        'SELECT part_id AS "partId",variant_id AS "variantId",source,revision,status,active,reviewed FROM fitment_evidence WHERE part_id=ANY($1::uuid[]) AND variant_id=$2 AND active AND reviewed',
        [data.map(x => x.id), variant],
      );
      for (const part of data) {
        const fit = resolveFitment(part.id, variant, e.rows);
        part.fitment = { status: fit.status, requiresReview: fit.requiresReview };
      }
    }
    return { status: 200, body: { data, nextCursor: r.rows.length > Number(limit) ? data.at(-1).id : null } };
  };
}
