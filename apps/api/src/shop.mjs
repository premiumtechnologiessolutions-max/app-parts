import { createMemo } from './memo.mjs';
import { ServiceError } from './service-error.mjs';
import { resolveFitment, fitWithClaim } from '../../../packages/domain/src/fitment.mjs';
import { conditions } from '../../../packages/domain/src/offer.mjs';
import { normalizeLebanesePhone } from '../../../packages/domain/src/phone.mjs';
import {
  kinds,
  zones,
  kindsInZone,
  matchKinds,
  normalizeTerm,
  searchIntent,
} from '../../../packages/domain/src/taxonomy.mjs';

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = v => typeof v === 'string' && uuid.test(v);
/** How a car is named wherever it is listed; `v` is vehicle_variants. */
export const carFields =
  'v.id,v.make,v.make_ar AS "makeAr",v.model,v.model_ar AS "modelAr",v.model_year AS year,v.engine_code AS engine,v.body';
import { market } from '../../../packages/domain/src/market.mjs';
const CURRENCY = market.currency;
const PAGE = 60;
const OFFER_PAGE = 50;
function pageNumber(value = '1') {
  if (!/^[1-9][0-9]{0,7}$/.test(value)) throw new ServiceError('INVALID_FILTER', 400);
  return Number(value);
}

function filters(query, allowed) {
  const out = {},
    seen = new Set();
  for (const [k, v] of query) {
    if (!allowed.includes(k) || seen.has(k)) throw new ServiceError('INVALID_FILTER', 400);
    seen.add(k);
    if (v !== '') out[k] = k === 'variant' ? v.toLowerCase() : v;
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
const evidence = (status, car = '$4') =>
  `EXISTS(SELECT 1 FROM fitment_evidence x WHERE x.part_id=p.id AND x.variant_id=${car} AND x.active AND x.reviewed AND x.status='${status}')`;
// Never send a reviewer's identity or free-text notes to shoppers.
const basisSql = `CASE WHEN x.reviewed_by IS NOT NULL AND x.reviewed_at IS NOT NULL THEN 'reviewer'
 WHEN EXISTS(SELECT 1 FROM documented_fitment d JOIN current_catalogue_sources z ON z.id=d.source_id WHERE d.evidence_id=x.id) THEN 'documented' ELSE 'unverified' END`;
const fitBasis = (fit, source) =>
  fit === null
    ? null
    : fit === 'verified'
      ? (source ?? 'unverified')
      : fit === 'claimed'
        ? 'supplier'
        : fit === 'incompatible'
          ? fit
          : 'unverified';
// A claim belongs to a supplier and part. Join it to each live offer before filtering and pricing.
const claims = variant =>
  `LEFT JOIN supplier_fitment f ON f.organization_id=o.organization_id AND f.part_id=o.part_id AND f.variant_id=${variant}`;

/** Parts whose number, maker or description holds what was typed. `$n` is the pattern from `piece`. */
const named = n =>
  `(SELECT id FROM parts WHERE numbered AND lower(part_number) LIKE $${n} UNION ALL SELECT id FROM parts WHERE lower(description) LIKE $${n}
    UNION ALL SELECT r.part_id FROM part_references r JOIN current_catalogue_sources z ON z.id=r.source_id WHERE lower(r.reference) LIKE $${n}
    UNION ALL SELECT x.id FROM parts x JOIN manufacturers y ON y.id=x.manufacturer_id WHERE lower(y.name) LIKE $${n})`;
const piece = typed => '%' + typed.toLowerCase().replace(/[\\%_]/g, '\\$&') + '%';

export function createShop(client, { memo = createMemo() } = {}) {
  // The same question gets the same answer for a few seconds, whatever order its parts were written in.
  const once = (name, query, work) =>
    memo.get(name + '?' + new URLSearchParams([...query].sort()).toString(), work);
  const lowest = async (list, variant = null) => {
    const r = await client.query(
      `SELECT p.kind,min(o.unit_minor)::text AS "fromMinor" FROM ${live} JOIN parts p ON p.id=o.part_id
       WHERE o.currency=$1 AND p.kind=ANY($2::text[]) ${variant ? `AND NOT ${evidence('incompatible', '$3')}` : ''} GROUP BY p.kind`,
      [CURRENCY, list, ...(variant ? [variant] : [])],
    );
    return Object.fromEntries(r.rows.map(x => [x.kind, x.fromMinor]));
  };
  const shop = {
    /** Something that is for sale, or whether it fits, may have changed. */
    changed: () => memo.clear(),
    /** Every make and its models. Years come separately, one model at a time: together they are thousands. */
    async vehicles() {
      const r = await client.query(
        `SELECT v.make,coalesce(max(v.make_ar),v.make) AS "makeAr",v.model,coalesce(max(v.model_ar),v.model) AS "modelAr",
          (array_agg(v.body ORDER BY v.model_year DESC))[1] AS body
         FROM vehicle_variants v WHERE v.listed AND v.body IS NOT NULL GROUP BY v.make,v.model ORDER BY v.make,v.model`,
      );
      const makes = new Map();
      for (const { make, makeAr, ...model } of r.rows) {
        if (!makes.has(make)) makes.set(make, { make, makeAr, models: [] });
        makes.get(make).models.push(model);
      }
      return [...makes.values()];
    },
    /** The parts that can be ordered now, for the list of addresses that search engines read. */
    async onSale() {
      const r = await client.query(
        `SELECT DISTINCT o.part_id AS id FROM ${live} JOIN parts p ON p.id=o.part_id WHERE o.currency=$1 AND p.hidden_at IS NULL AND p.kind=ANY($2::text[]) ORDER BY id LIMIT 20000`,
        [CURRENCY, Object.keys(kinds)],
      );
      return r.rows.map(x => x.id);
    },
    /** One model's years, newest first. An empty engine means none has been sourced. */
    async years(query) {
      const f = filters(query, ['make', 'model']);
      if (!f.make || !f.model) throw new ServiceError('INVALID_FILTER', 400);
      const r = await client.query(
        `SELECT ${carFields},v.market,v.source,
 (SELECT coalesce(jsonb_agg(spec),'[]') FROM (SELECT s.generation,s.trim_name AS trim,s.engine_code AS engine,s.transmission,s.fuel,s.displacement_cc AS "displacementCc",s.region,s.local_availability AS "localAvailability",z.publisher,z.revision FROM variant_specs s JOIN current_catalogue_sources z ON z.id=s.source_id WHERE s.variant_id=v.id ORDER BY s.generation,s.trim_name,s.engine_code,z.revision LIMIT 50) spec) AS specifications
 FROM vehicle_variants v WHERE v.listed AND v.body IS NOT NULL AND v.make=$1 AND v.model=$2 ORDER BY v.model_year DESC,v.engine_code LIMIT 500`,
        [f.make, f.model],
      );
      return r.rows;
    },
    /** The lowest price of every kind that is on sale. With a car, what is known not to fit it does not count. */
    async stock(query) {
      const { variant } = filters(query, ['variant']);
      const all = await memo.get('lowest', () => lowest(Object.keys(kinds)));
      if (!variant) return all;
      // Only a kind with a part that is known not to fit this car can have another lowest price for it.
      const r = await client.query(
        `SELECT DISTINCT p.kind FROM fitment_evidence x JOIN parts p ON p.id=x.part_id WHERE x.variant_id=$1 AND x.active AND x.reviewed AND x.status='incompatible' AND p.kind=ANY($2::text[])`,
        [variant, Object.keys(all)],
      );
      const other = r.rows.map(x => x.kind);
      if (!other.length) return all;
      const same = Object.entries(all).filter(([kind]) => !other.includes(kind));
      return { ...Object.fromEntries(same), ...(await lowest(other, variant)) };
    },
    async parts(query) {
      const f = filters(query, ['zone', 'kind', 'q', 'variant', 'condition', 'fit', 'side', 'page']);
      if (f.side && !['left', 'right'].includes(f.side)) throw new ServiceError('INVALID_FILTER', 400);
      if (f.zone && !zones.includes(f.zone)) throw new ServiceError('INVALID_FILTER', 400);
      if (f.kind && !Object.hasOwn(kinds, f.kind)) throw new ServiceError('INVALID_FILTER', 400);
      if (f.condition && !conditions.includes(f.condition)) throw new ServiceError('INVALID_FILTER', 400);
      if (f.fit && (f.fit !== 'mine' || !f.variant)) throw new ServiceError('INVALID_FILTER', 400);
      if (f.q && f.q.length > 80) throw new ServiceError('INVALID_FILTER', 400);
      const page = pageNumber(f.page);
      let wanted = f.kind ? [f.kind] : f.zone ? kindsInZone(f.zone) : Object.keys(kinds);
      const matched = f.q ? matchKinds(f.q) : null;
      // A recognised word narrows by kind; anything else is treated as a part number or maker.
      const text = f.q && !matched.length ? f.q.trim() : null;
      if (matched?.length) wanted = wanted.filter(k => matched.includes(k));
      const r = await client.query(
        `SELECT p.id,p.kind,CASE WHEN p.numbered THEN p.part_number END AS "partNumber",p.description,m.name AS manufacturer,
     count(o.id)::int AS offers,min(o.unit_minor)::text AS "fromMinor",
     jsonb_strip_nulls(jsonb_build_object(${conditions.map(c => `'${c}',(min(o.unit_minor) FILTER (WHERE o.condition='${c}'))::text`).join()})) AS prices,
     CASE WHEN $4::uuid IS NULL THEN NULL WHEN ${evidence('verified')} THEN 'verified'
          WHEN bool_or(o.claimed) THEN 'claimed' ELSE 'unknown' END AS fit,
     (SELECT ${basisSql} FROM fitment_evidence x WHERE x.part_id=p.id AND x.variant_id=$4 AND x.status='verified' AND x.active AND x.reviewed ORDER BY 1 LIMIT 1) AS basis,
     (array_agg(o.id ORDER BY o.unit_minor,o.id) FILTER (WHERE o.claimed))[1] AS "claimedOffer",
     min(o.unit_minor) FILTER (WHERE o.claimed) AS "claimedMinor",
     (array_agg(o.condition ORDER BY o.unit_minor,o.id) FILTER (WHERE o.claimed))[1] AS "claimedCondition"
    FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id
    LEFT JOIN (SELECT o.id,o.part_id,o.unit_minor,o.condition,f.part_id IS NOT NULL AS claimed
      FROM ${live} ${claims('$4')}
      WHERE o.currency=$3 AND ($5::text IS NULL OR o.condition=$5)) o ON o.part_id=p.id
    WHERE p.hidden_at IS NULL AND p.kind=ANY($1::text[])${f.side ? ' AND p.description ~* $' + (text ? 8 : 7) : ''}${text ? ` AND p.id IN ${named(7)}` : ''}
     AND ($4::uuid IS NULL OR NOT ${evidence('incompatible')})
     AND (NOT $2::boolean OR ${evidence('verified')} OR o.claimed)
    GROUP BY p.id,m.name HAVING $5::text IS NULL OR count(o.id)>0
    ORDER BY CASE WHEN $4::uuid IS NULL THEN 0 WHEN ${evidence('verified')} THEN 0 WHEN bool_or(o.claimed) THEN 1 ELSE 2 END,
      count(o.id)>0 DESC,min(o.unit_minor),p.id
    LIMIT ${PAGE + 1} OFFSET $6`,
        [
          wanted,
          !!f.fit,
          CURRENCY,
          f.variant ?? null,
          f.condition ?? null,
          (page - 1) * PAGE,
          ...(text ? [piece(text)] : []),
          ...(f.side
            ? [
                f.side === 'left'
                  ? '(?:^|[^[:alnum:]])(left|lh|gauche|شمال|يسار|الشمال|اليسار)(?:$|[^[:alnum:]])'
                  : '(?:^|[^[:alnum:]])(right|rh|droite?|يمين|اليمين)(?:$|[^[:alnum:]])',
              ]
            : []),
        ],
      );
      return {
        items: r.rows.slice(0, PAGE).map(x => ({
          ...present(x),
          offers: x.offers,
          fromMinor: x.fromMinor,
          prices: x.prices ?? {},
          currency: CURRENCY,
          fit: x.fit,
          fitBasis: fitBasis(x.fit, x.basis),
          ...(x.fit === 'claimed' && {
            claim: { offer: x.claimedOffer, condition: x.claimedCondition, unitMinor: x.claimedMinor },
          }),
        })),
        page,
        truncated: r.rows.length > PAGE,
      };
    },
    /**
     * Counts a search that found nothing, so that the word can be taught or the part found. Only the words are kept,
     * and not those that could be about a person. `admit` may refuse.
     */
    async noteMiss(query, admit = () => {}) {
      const { q, ...rest } = filters(query, [
        'zone',
        'kind',
        'q',
        'variant',
        'condition',
        'fit',
        'side',
        'page',
      ]);
      const term = normalizeTerm(q ?? '').replace(/\s+/g, ' ');
      if (
        Object.keys(rest).some(k => k !== 'variant') ||
        term.length < 2 ||
        term.length > 40 ||
        searchIntent(term) ||
        matchKinds(term).length
      )
        return;
      if (term.includes('@') || normalizeLebanesePhone(term)) return;
      admit();
      // The driver's car may have hidden it. Then the word was understood and only the part does not fit.
      await client.query(
        `SELECT note_missed_search($1) WHERE NOT EXISTS(SELECT 1 FROM parts p WHERE p.hidden_at IS NULL AND p.kind IS NOT NULL AND p.id IN ${named(2)})`,
        [term, piece(term)],
      );
    },
    async part(id, query) {
      const f = filters(query, ['variant', 'offer', 'page', 'condition']);
      const page = pageNumber(f.page);
      if (
        (f.condition && !conditions.includes(f.condition)) ||
        (f.offer && !isUuid(f.offer)) ||
        (page > 1 && !f.condition)
      )
        throw new ServiceError('INVALID_FILTER', 400);
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      const p = await client.query(
        'SELECT p.id,p.kind,CASE WHEN p.numbered THEN p.part_number END AS "partNumber",p.description,m.name AS manufacturer FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id WHERE p.id=$1 AND p.kind IS NOT NULL AND p.hidden_at IS NULL',
        [id],
      );
      if (!p.rows[0] || !kinds[p.rows[0].kind]) throw new ServiceError('NOT_FOUND', 404);
      const part = p.rows[0];
      // Page per condition so even a single expensive new offer remains discoverable.
      // Resolve a selected id against today's ranking, also on reload and checkout.
      const [review, o] = await Promise.all([
        f.variant
          ? client.query(
              `SELECT part_id AS "partId",variant_id AS "variantId",source,revision,status,active,reviewed,${basisSql} AS basis FROM fitment_evidence x WHERE part_id=$1 AND variant_id=$2 AND active AND reviewed ORDER BY basis`,
              [id, f.variant],
            )
          : null,
        client.query(
          `WITH ranked AS (
          SELECT o.id,o.version,o.condition,o.currency,o.unit_minor,s.name AS supplier,
            LEAST(i.on_hand-i.reserved,100)::int AS available,f.part_id IS NOT NULL AS claimed,
            ((row_number() OVER (PARTITION BY o.condition ORDER BY o.unit_minor,o.id)-1)/${OFFER_PAGE}+1)::int AS page,
            count(*) OVER (PARTITION BY o.condition)::int AS total,
            min(o.unit_minor) OVER (PARTITION BY o.condition)::text AS low,
            max(o.unit_minor) OVER ()::text AS high, bool_or(f.part_id IS NOT NULL) OVER () AS any_claim
          FROM ${live} ${claims('$3')} WHERE o.part_id=$1 AND o.currency=$2
        ), pages AS (
          SELECT *,coalesce(max(page) FILTER (WHERE id=$4) OVER (PARTITION BY condition),
            CASE WHEN condition=$5 AND ($6::bigint-1)*${OFFER_PAGE}<total THEN $6 ELSE 1 END) AS wanted FROM ranked
        ) SELECT id,version,condition,currency,unit_minor::text AS "unitMinor",supplier,available,claimed,
          page,total,low,high,any_claim FROM pages WHERE page=wanted ORDER BY unit_minor,id`,
          [id, CURRENCY, f.variant ?? null, f.offer ?? null, f.condition ?? null, page],
        ),
      ]);
      const resolved = review && resolveFitment(part.id, f.variant, review.rows);
      const basis = review?.rows.find(r => r.status === 'verified')?.basis;
      const fit = claimed => (resolved ? fitWithClaim(resolved, claimed) : null);
      const groups = {};
      const offers = o.rows.map(
        ({ page, total, low, claimed, id, version, condition, currency, unitMinor, supplier, available }) => {
          groups[condition] ??= {
            condition,
            fromMinor: low,
            offers: total,
            page,
            truncated: page * OFFER_PAGE < total,
          };
          return {
            id,
            version,
            condition,
            currency,
            unitMinor,
            supplier,
            available,
            fit: fit(claimed),
            fitBasis: fitBasis(fit(claimed), basis),
          };
        },
      );
      return {
        ...present(part),
        fit: fit(o.rows[0]?.any_claim),
        fitBasis: fitBasis(fit(o.rows[0]?.any_claim), basis),
        offers,
        groups,
        highMinor: o.rows[0]?.high ?? null,
      };
    },
  };
  return {
    ...shop,
    onSale: () => once('onSale', [], () => shop.onSale()),
    vehicles: () => once('vehicles', [], () => shop.vehicles()),
    years: query => once('years', query, () => shop.years(query)),
    stock: query => once('stock', query, () => shop.stock(query)),
    parts: query => once('parts', query, () => shop.parts(query)),
  };
}
