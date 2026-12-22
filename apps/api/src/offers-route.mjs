const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createOffersRoute({ client }) {
  return async req => {
    const url = new URL(req.url, 'http://localhost');
    const m = /^\/v1\/catalog\/parts\/([^/]+)\/offers$/.exec(url.pathname);
    if (!m) return null;
    const error = (status, code) => ({ status, body: { error: { code } } });
    if (req.method !== 'GET') return { ...error(405, 'METHOD_NOT_ALLOWED'), headers: { Allow: 'GET' } };
    const currency = url.searchParams.get('currency');
    if (
      !uuid.test(m[1]) ||
      !currency ||
      !/^[A-Z]{3}$/.test(currency) ||
      [...url.searchParams.keys()].some(k => k !== 'currency') ||
      url.searchParams.getAll('currency').length !== 1
    )
      return error(400, 'INVALID_FILTER');
    const r = await client.query(
      "SELECT o.id,o.version,o.condition,o.currency,o.unit_minor::text AS \"unitMinor\",s.name AS supplier,(i.on_hand-i.reserved)::text AS available FROM supplier_offers o JOIN inventory i ON i.offer_id=o.id JOIN organizations s ON s.id=o.organization_id WHERE o.part_id=$1 AND o.currency=$2 AND o.status='active' AND s.status='active' AND i.on_hand>i.reserved ORDER BY o.unit_minor,o.id LIMIT 51",
      [m[1], currency],
    );
    return { status: 200, body: { data: r.rows.slice(0, 50), truncated: r.rows.length > 50 } };
  };
}
