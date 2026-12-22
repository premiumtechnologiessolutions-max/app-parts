import { ServiceError } from './vehicle-service.mjs';
import { resolveFitment, fitWithClaim } from '../../../packages/domain/src/fitment.mjs';
import { conditions } from '../../../packages/domain/src/offer.mjs';
import { kinds, zones, kindsInZone, matchKinds } from '../../../packages/domain/src/taxonomy.mjs';

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = v => typeof v === 'string' && uuid.test(v);
const CURRENCY = 'USD';
const PAGE = 60;
const fitRank = { verified: 0, claimed: 1, unknown: 2, incompatible: 3 };

function filters(query, allowed) {
  const out = {};
  for (const [k, v] of query) {
    if (!allowed.includes(k) || k in out) throw new ServiceError('INVALID_FILTER', 400);
    if (v !== '') out[k] = v;
  }
  if (out.variant && !isUuid(out.variant)) throw new ServiceError('INVALID_FILTER', 400);
  return out;
}
const present = row => ({
  id: row.id,
  kind: row.kind,
  zone: kinds[row.kind].zone,
  name: { ar: kinds[row.kind].ar, en: kinds[row.kind].en },
  partNumber: row.partNumber,
  description: row.description,
  manufacturer: row.manufacturer,
});

// Offers a driver can order right now.
const live = `supplier_offers o JOIN inventory i ON i.offer_id=o.id AND i.on_hand>i.reserved JOIN organizations s ON s.id=o.organization_id AND s.status='active' AND o.status='active'`;
const evidence = status =>
  `EXISTS(SELECT 1 FROM fitment_evidence x WHERE x.part_id=p.id AND x.variant_id=$4 AND x.active AND x.reviewed AND x.status='${status}')`;
const claim = `EXISTS(SELECT 1 FROM ${live} JOIN supplier_fitment f ON f.organization_id=o.organization_id AND f.part_id=o.part_id WHERE o.part_id=p.id AND o.currency=$3 AND f.variant_id=$4)`;

export function createShop(client) {
  /** Answers `fit(partId, offerId)`: without an offer, the best that any supplier selling it now says. */
  async function fitment(ids, variant) {
    if (!variant || !ids.length) return () => null;
    const [e, said] = await Promise.all([
      client.query(
        'SELECT part_id AS "partId",variant_id AS "variantId",source,revision,status,active,reviewed FROM fitment_evidence WHERE part_id=ANY($1::uuid[]) AND variant_id=$2 AND active AND reviewed',
        [ids, variant],
      ),
      client.query(
        `SELECT o.part_id AS "partId",o.id AS "offerId" FROM ${live} JOIN supplier_fitment f ON f.organization_id=o.organization_id AND f.part_id=o.part_id AND f.variant_id=$2 WHERE o.part_id=ANY($1::uuid[]) AND o.currency=$3`,
        [ids, variant, CURRENCY],
      ),
    ]);
    return (id, offer) =>
      fitWithClaim(
        resolveFitment(id, variant, e.rows),
        said.rows.some(s => s.partId === id && (!offer || s.offerId === offer)),
      );
  }
  return {
    // make > model > year > engine, already grouped the way a driver answers the question.
    async vehicles() {
      const r = await client.query(
        'SELECT id,make,make_ar AS "makeAr",model,model_ar AS "modelAr",model_year AS year,engine_code AS engine,body FROM vehicle_variants WHERE body IS NOT NULL ORDER BY make,model,model_year DESC,engine_code LIMIT 5000',
      );
      const makes = new Map();
      for (const v of r.rows) {
        if (!makes.has(v.make))
          makes.set(v.make, { make: v.make, makeAr: v.makeAr ?? v.make, models: new Map() });
        const models = makes.get(v.make).models;
        if (!models.has(v.model))
          models.set(v.model, { model: v.model, modelAr: v.modelAr ?? v.model, variants: [] });
        models.get(v.model).variants.push({ id: v.id, year: v.year, engine: v.engine, body: v.body });
      }
      return [...makes.values()].map(m => ({ ...m, models: [...m.models.values()] }));
    },
    async parts(query) {
      const f = filters(query, ['zone', 'q', 'variant', 'condition', 'fit']);
      if (f.zone && !zones.includes(f.zone)) throw new ServiceError('INVALID_FILTER', 400);
      if (f.condition && !conditions.includes(f.condition)) throw new ServiceError('INVALID_FILTER', 400);
      if (f.fit && (f.fit !== 'mine' || !f.variant)) throw new ServiceError('INVALID_FILTER', 400);
      if (f.q && f.q.length > 80) throw new ServiceError('INVALID_FILTER', 400);
      let wanted = f.zone ? kindsInZone(f.zone) : Object.keys(kinds);
      const matched = f.q ? matchKinds(f.q) : null;
      // A recognised word narrows by kind; anything else is treated as a part number or maker.
      const text = f.q && !matched.length ? f.q.trim() : null;
      if (matched?.length) wanted = wanted.filter(k => matched.includes(k));
      const r = await client.query(
        `SELECT p.id,p.kind,p.part_number AS "partNumber",p.description,m.name AS manufacturer,
     count(o.id)::int AS offers,min(o.unit_minor)::text AS "fromMinor",
     jsonb_strip_nulls(jsonb_build_object(${conditions.map(c => `'${c}',(min(o.unit_minor) FILTER (WHERE o.condition='${c}'))::text`).join()})) AS prices
    FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id
    LEFT JOIN (SELECT o.id,o.part_id,o.unit_minor,o.condition FROM ${live}
      WHERE o.currency=$3 AND ($5::text IS NULL OR o.condition=$5)) o ON o.part_id=p.id
    WHERE p.kind=ANY($1::text[]) AND ($2::text IS NULL OR strpos(lower(p.part_number),lower($2))>0 OR strpos(lower(m.name),lower($2))>0 OR strpos(lower(p.description),lower($2))>0)
     AND ($4::uuid IS NULL OR NOT ${evidence('incompatible')})
     AND (NOT $6::boolean OR ${evidence('verified')} OR ${claim})
    GROUP BY p.id,m.name HAVING $5::text IS NULL OR count(o.id)>0
    ORDER BY CASE WHEN $4::uuid IS NULL THEN 0 WHEN ${evidence('verified')} THEN 0 WHEN ${claim} THEN 1 ELSE 2 END,count(o.id)>0 DESC,min(o.unit_minor),p.id
    LIMIT ${PAGE + 1}`,
        [wanted, text, CURRENCY, f.variant ?? null, f.condition ?? null, !!f.fit],
      );
      const rows = r.rows.slice(0, PAGE);
      const fit = await fitment(
        rows.map(x => x.id),
        f.variant,
      );
      const items = rows.map(x => ({
        ...present(x),
        offers: x.offers,
        fromMinor: x.fromMinor,
        prices: x.prices ?? {},
        currency: CURRENCY,
        fit: fit(x.id),
      }));
      return {
        items: items
          .filter(x => !f.fit || ['verified', 'claimed'].includes(x.fit)) // conflicting evidence resolves to unknown
          .sort((a, b) => (fitRank[a.fit] ?? 0) - (fitRank[b.fit] ?? 0)),
        truncated: r.rows.length > PAGE,
      };
    },
    async part(id, query) {
      const f = filters(query, ['variant']);
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      const p = await client.query(
        'SELECT p.id,p.kind,p.part_number AS "partNumber",p.description,m.name AS manufacturer FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id WHERE p.id=$1 AND p.kind IS NOT NULL',
        [id],
      );
      if (!p.rows[0] || !kinds[p.rows[0].kind]) throw new ServiceError('NOT_FOUND', 404);
      const fit = await fitment([id], f.variant);
      const o = await client.query(
        'SELECT o.id,o.version,o.condition,o.currency,o.unit_minor::text AS "unitMinor",s.name AS supplier,LEAST(i.on_hand-i.reserved,100)::int AS available FROM ' +
          live +
          ' WHERE o.part_id=$1 AND o.currency=$2 ORDER BY o.unit_minor,o.id LIMIT 50',
        [id, CURRENCY],
      );
      return { ...present(p.rows[0]), fit: fit(id), offers: o.rows.map(x => ({ ...x, fit: fit(id, x.id) })) };
    },
  };
}
