import { reconciliation } from './reconciliation.mjs';
import { bookingAccess } from './booking-access.mjs';
import { randomUUID } from 'node:crypto';
import jpeg from 'jpeg-js';
import { maxPriceMinor } from '../../../packages/domain/src/offer.mjs';

import { parseDollars } from '../../../packages/domain/src/money.mjs';
import { carFields, isUuid } from './shop.mjs';
import { ServiceError } from './service-error.mjs';
import { asFile } from './http-routes.mjs';

function check(ok) {
  if (!ok) throw new ServiceError('INVALID_ENTRY', 422);
}
function found(ok) {
  if (!ok) throw new ServiceError('NOT_FOUND', 404);
}
function fields(o, list) {
  check(
    o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every(k => list.split(' ').includes(k)),
  );
}
function clean(s, max = 80, min = 1) {
  check(typeof s === 'string' && s.trim().length >= min && s.length <= max && !/[\p{Cc}\p{Cf}]/u.test(s));
  return s.trim();
}
const number = (v, lo = 0, hi = 2147483646) => Number.isInteger(v) && v >= lo && v <= hi;
function url(s) {
  clean(s, 600);
  check(URL.canParse(s) && /^https:\/\/[^\s]+$/i.test(s));
  const u = new URL(s);
  check(!u.username && !u.password);
  return u.href;
}
const date = s =>
  typeof s === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
const prefix = 'data:image/jpeg;base64,';
function picture(value) {
  check(typeof value === 'string' && value.length <= 240000 && value.startsWith(prefix));
  try {
    const bytes = Uint8Array.from(atob(value.slice(prefix.length)), c => c.charCodeAt(0));
    const { width, height, data } = jpeg.decode(bytes, {
      useTArray: true,
      maxResolutionInMP: 1,
      maxMemoryUsageInMB: 32,
      tolerantDecoding: false,
    });
    check(width >= 120 && height >= 80 && width <= 1200 && height <= 1200);
    // Re-encode pixels only. Drop GPS, EXIF, comments and any trailing data.
    const encoded = prefix + jpeg.encode({ width, height, data }, 80).data.toString('base64');
    check(encoded.length <= 240000);
    return encoded;
  } catch {
    throw new ServiceError('INVALID_PHOTO', 422);
  }
}
function vehicle(v) {
  fields(v, 'id revision make model makeAr modelAr year engine body source profile listed photo credit');
  check(
    number(v.year, 1886, new Date().getUTCFullYear() + 1) &&
      typeof v.listed === 'boolean' &&
      ['sedan', 'hatch', 'suv', 'pickup', 'van'].includes(v.body),
  );
  const profile = v.profile;
  fields(profile, 'generation chassis trim fuel drive cc');
  const p = {};
  for (const key of ['generation', 'chassis', 'trim', 'fuel', 'drive'])
    if (profile[key]) p[key] = clean(profile[key], 65);
  if (p.fuel) check(['petrol', 'diesel', 'electric', 'hybrid'].includes(p.fuel));
  if (p.drive) check(['RWD', 'FWD', 'AWD', '4WD'].includes(p.drive));
  if (profile.cc != null) {
    check(number(profile.cc, 1, 20000));
    p.cc = profile.cc;
  }
  const engine = clean(v.engine, 40, 0);
  check(!engine || (p.generation && p.chassis));
  if (v.revision === -1) check(!v.engine || p.trim);
  const source = /^wikidata:Q\d+$/.test(v.source) && v.revision >= 0 ? clean(v.source) : url(v.source);
  const entry = {
    make: clean(v.make, 50),
    model: clean(v.model),
    makeAr: clean(v.makeAr, 50),
    modelAr: clean(v.modelAr),
    year: v.year,
    engine,
    body: v.body,
    profile: p,
    source,
    listed: v.listed,
  };
  return withPhoto(entry, v);
}
function withPhoto(entry, v) {
  if (v.photo === 'remove') entry.photo = 'remove';
  else if (v.photo !== undefined) {
    entry.credit = clean(v.credit, 120, 2);
    entry.photo = picture(v.photo);
  }
  return entry;
}
function insurer(v) {
  fields(v, 'id revision name nameAr covers active source until photo credit');
  check(
    typeof v.active === 'boolean' &&
      date(v.until) &&
      typeof v.covers === 'string' &&
      v.covers.length > 0 &&
      /^b?m?t?a?$/.test(v.covers),
  );
  return withPhoto(
    {
      name: clean(v.name, 90, 2),
      nameAr: clean(v.nameAr, 90, 2),
      covers: v.covers,
      source: url(v.source),
      active: v.active,
      until: v.until,
    },
    v,
  );
}
function tariff(v) {
  fields(v, 'id revision company cover ceiling premium source reviewed until active');
  check(
    typeof v.company === 'string' &&
      /^[a-z][a-z0-9_]{1,39}$/.test(v.company) &&
      ['a', 'b', 't', 'm'].includes(v.cover),
  );
  check(
    number(v.ceiling, 1) &&
      number(v.premium, 1, 999999) &&
      date(v.reviewed) &&
      date(v.until) &&
      v.until >= v.reviewed &&
      typeof v.active === 'boolean',
  );
  return { ...v, source: url(v.source) };
}
const termColumns = `company,cover,ceiling,premium,source,reviewed::text,valid_through::text AS until`;
const today = "(now() AT TIME ZONE 'Asia/Beirut')::date";
const providerColumns = `code,name,name_ar AS "nameAr",source AS url,covers,valid_through::text AS until`;
const reads = {
  companies: `SELECT id,code,name,name_ar AS "nameAr",covers,source,valid_through::text AS until,valid_through<${today} AS expired,active,revision,(SELECT credit FROM insurer_marks WHERE provider_id=id) AS credit FROM insurance_providers WHERE strpos(lower(concat_ws(' ',code,name,name_ar)),lower($1))>0 ORDER BY name,id`,
  stock: `SELECT o.id,o.version AS revision,o.condition,o.status,o.unit_minor::int AS "unitMinor",i.on_hand::int AS stock,i.reserved::int AS reserved,s.name AS supplier,p.kind,m.name AS manufacturer,CASE WHEN p.numbered THEN p.part_number END AS reference
 FROM supplier_offers o JOIN organizations s ON s.id=o.organization_id JOIN inventory i ON i.offer_id=o.id JOIN parts p ON p.id=o.part_id JOIN manufacturers m ON m.id=p.manufacturer_id
 WHERE o.currency='USD' AND o.status<>'withdrawn' AND strpos(lower(concat_ws(' ',s.name,m.name,p.part_number,p.kind,p.description)),lower($1))>0 ORDER BY s.name,m.name,p.part_number,o.id`,
  vehicles: `SELECT ${carFields},v.profile,v.listed,v.source,v.revision,x.credit FROM vehicle_variants v LEFT JOIN vehicle_photos x ON x.variant_id=v.id
 WHERE v.market='LB' AND v.body IS NOT NULL AND strpos(lower(concat_ws(' ',v.make,v.model,v.model_year,v.make_ar,v.model_ar,v.engine_code,v.profile->>'generation',v.profile->>'trim',v.profile->>'chassis')),lower($1))>0 ORDER BY v.make,v.model,v.model_year DESC,v.id`,
  terms: `SELECT id,${termColumns},active,revision FROM insurance_terms t WHERE EXISTS(SELECT 1 FROM insurance_providers p WHERE p.code=t.company AND strpos(lower(concat_ws(' ',p.code,p.name,p.name_ar)),lower($1))>0) ORDER BY company,cover,ceiling`,
};
const guarded = (db, work) => async args => {
  const actor = args.ctx.accountId;
  try {
    await db.query('SELECT owner_name($1)', [actor]);
    return await work(args, actor);
  } catch (e) {
    if (['42501', 'P0002'].includes(e.code)) found(false);
    if (['23505', '40001'].includes(e.code)) throw new ServiceError('STALE_ENTRY', 409);
    if (['23514', '22023', '22003', '23502', '22007', '22008'].includes(e.code)) check(false);
    throw e;
  }
};
export function operationRoutes(db, browse, scarce) {
  const path = '/v1/admin/operations/';
  return [
    ...bookingAccess(db, guarded, browse, scarce),
    ...reconciliation(db, guarded, browse, scarce),
    {
      method: 'GET',
      path: '/v1/shop/photo/:id',
      auth: false,
      limit: browse,
      handle: async ({ params }) => {
        found(isUuid(params.id));
        const { rows } = await db.query(
          'SELECT photo FROM vehicle_photos JOIN vehicle_variants ON id=variant_id WHERE listed AND variant_id=$1',
          [params.id],
        );
        found(rows.length);
        return asFile(
          'image/jpeg',
          Uint8Array.from(atob(rows[0].photo.slice(prefix.length)), c => c.charCodeAt(0)),
        );
      },
    },
    {
      method: 'GET',
      path: '/v1/shop/insurer-mark/:id',
      auth: false,
      limit: browse,
      handle: async ({ params }) => {
        found(isUuid(params.id));
        const {
          rows: [row],
        } = await db.query(
          'SELECT photo FROM insurer_marks JOIN listed_insurers ON id=provider_id WHERE provider_id=$1',
          [params.id],
        );
        found(row);
        return asFile(
          'image/jpeg',
          Uint8Array.from(atob(row.photo.slice(prefix.length)), c => c.charCodeAt(0)),
        );
      },
    },
    {
      method: 'GET',
      path: '/v1/shop/insurers',
      auth: false,
      limit: browse,
      handle: async () =>
        (
          await db.query(
            `SELECT ${providerColumns},m.provider_id AS mark,m.credit,p.revision FROM listed_insurers p LEFT JOIN insurer_marks m ON m.provider_id=p.id ORDER BY name,code`,
          )
        ).rows,
    },
    {
      method: 'GET',
      path: '/v1/shop/terms',
      auth: false,
      limit: browse,
      handle: async () =>
        (
          await db.query(
            `SELECT ${termColumns} FROM insurance_terms t WHERE active AND EXISTS(SELECT 1 FROM listed_insurers p WHERE p.code=t.company AND strpos(p.covers,t.cover)>0) AND ${today} BETWEEN reviewed AND valid_through ORDER BY company,cover,ceiling`,
          )
        ).rows,
    },
    {
      method: 'GET',
      path: path + ':section',
      limit: browse,
      handle: guarded(db, async ({ params, query }) => {
        if (params.section === 'directory')
          return (
            await db.query(
              `SELECT ${providerColumns},active AND (valid_through IS NULL OR valid_through>=${today}) AS listed FROM insurance_providers ORDER BY name,code`,
            )
          ).rows;
        if (params.section === 'access') return { owner: true };
        if (params.section === 'demand')
          return (
            await db.query(`
        SELECT v.make,v.model,v.model_year AS year,r.kind,count(*)::int AS total,count(*) FILTER(WHERE NOT EXISTS(SELECT 1 FROM request_replies a JOIN request_candidates x USING(request_id,offer_id) WHERE a.request_id=r.id))::int AS waiting
        FROM part_requests r JOIN vehicles c ON c.id=r.vehicle_id JOIN vehicle_variants v ON v.id=c.variant_id
        WHERE c.archived_at IS NULL AND r.closed_at IS NULL AND r.opened_at>now()-interval '30 days'
        GROUP BY v.make,v.model,v.model_year,r.kind ORDER BY waiting DESC,total DESC,year,v.make,v.model,r.kind LIMIT 20`)
          ).rows;
        found(Object.hasOwn(reads, params.section));
        const page = Number(query.get('page') ?? 1);
        check(number(page, 1, 100000));
        const q = clean(query.get('q') ?? '', 80, 0);
        const { rows } = await db.query(reads[params.section] + ' LIMIT 13 OFFSET $2', [q, (page - 1) * 12]);
        return { items: rows.slice(0, 12), more: rows.length > 12, page };
      }),
    },
    {
      method: 'GET',
      path: path + 'numbers/:id',
      limit: browse,
      handle: guarded(db, async ({ params }) => {
        found(isUuid(params.id));
        return (
          await db.query(
            `SELECT id,kind,reference,publisher,edition,source_url AS source,valid_through::text AS until FROM reviewed_numbers WHERE part_id=$1 AND withdrawn_at IS NULL ORDER BY reviewed_at DESC LIMIT 100`,
            [params.id],
          )
        ).rows;
      }),
    },
    {
      method: 'POST',
      path: path + 'numbers/:id',
      limit: scarce,
      handle: guarded(db, async ({ params, body: v }, actor) => {
        found(isUuid(params.id));
        let entry;
        if (v?.withdraw) {
          fields(v, 'withdraw');
          check(isUuid(v.withdraw));
          entry = v;
        } else {
          fields(v, 'kind reference publisher edition source until');
          check(['oem', 'manufacturer'].includes(v.kind) && date(v.until));
          entry = {
            kind: v.kind,
            reference: clean(v.reference, 80, 2),
            publisher: clean(v.publisher, 120, 2),
            edition: clean(v.edition),
            source: url(v.source),
            until: v.until,
          };
        }
        return (
          await db.query('SELECT owner_number($1,$2,$3) AS id', [actor, params.id, JSON.stringify(entry)])
        ).rows[0];
      }),
    },
    ...Object.keys(reads).map(section => ({
      method: 'POST',
      path: path + section,
      limit: scarce,
      ...(['vehicles', 'companies'].includes(section) && { maxBytes: 250000 }),
      handle: guarded(db, async ({ body: v }, actor) => {
        check(number(v?.revision, -1) && (v.revision === -1 ? v.id === undefined : isUuid(v.id)));
        const id = v.id ?? randomUUID();
        let result;
        if (section === 'stock') {
          fields(v, 'id revision stock price newStock reason');
          const cents = parseDollars(v.price);
          check(v.id && number(v.stock) && number(cents, 1, maxPriceMinor) && number(v.newStock, 0, 9999));
          result = await db.query('SELECT owner_stock($1,$2,$3,$4,$5,$6,$7) AS revision', [
            actor,
            id,
            v.revision,
            v.stock,
            cents,
            v.newStock,
            clean(v.reason, 180, 3),
          ]);
        } else {
          const sql =
            section === 'vehicles'
              ? 'SELECT owner_vehicle($1,$2,$3,$4) AS revision'
              : section === 'companies'
                ? 'SELECT owner_company($1,$2,$3,$4) AS revision'
                : 'SELECT owner_plan_rate($1,$2,$3,$4) AS revision';
          result = await db.query(sql, [
            actor,
            id,
            v.revision,
            JSON.stringify(
              section === 'vehicles' ? vehicle(v) : section === 'companies' ? insurer(v) : tariff(v),
            ),
          ]);
        }
        return { id, revision: result.rows[0].revision };
      }),
    })),
  ];
}
