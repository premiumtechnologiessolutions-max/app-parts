import { randomUUID } from 'node:crypto';
import { ServiceError } from './service-error.mjs';
import { isUuid, carFields } from './shop.mjs';
import { createAdminPlaces, placesWaiting } from './admin-places.mjs';
import { hashToken, newToken } from './session.mjs';
import { kinds, matchKinds } from '../../../packages/domain/src/taxonomy.mjs';
import { checkNewPart, maxCars } from '../../../packages/domain/src/offer.mjs';
import { checkReview, checkSupplier, patience } from '../../../packages/domain/src/admin.mjs';

const only = (input, keys) =>
  !!input &&
  typeof input === 'object' &&
  !Array.isArray(input) &&
  Object.keys(input).every(k => keys.includes(k));
const valid = ({ value, errors }) => {
  const [first] = Object.values(errors);
  if (first) throw new ServiceError(first, 422, errors);
  return value;
};
const uuid = v => {
  if (!isUuid(v)) throw new ServiceError('NOT_FOUND', 404);
  return v;
};
const cars = list => {
  if (!Array.isArray(list) || !list.length || list.length > maxCars || !list.every(isUuid))
    throw new ServiceError('NO_CARS', 422, { cars: 'NO_CARS' });
  return list;
};
const names = p => ({
  ...p,
  name: kinds[p.kind]
    ? { ar: kinds[p.kind].ar, en: kinds[p.kind].en }
    : { ar: p.partNumber ?? '', en: p.partNumber ?? '' },
});

// An order needs someone when it has stood at one step for longer than `patience`, or when its shop is suspended.
const limit = step => `now()-interval '${patience[step]} hours'`;
const stands = `CASE WHEN o.state='shipped' THEN 'shipped' WHEN c.agreed_at IS NOT NULL THEN 'agreed' WHEN c.confirmed_at IS NOT NULL THEN 'confirmed' ELSE 'placed' END`;
const since = `(SELECT max(e.created_at) FROM cod_order_events e WHERE e.order_id=o.id)`;
const late = `(o.state IN ('processing','shipped') AND (s.status<>'active' OR ${since}<CASE ${stands}
  ${Object.keys(patience)
    .map(k => `WHEN '${k}' THEN ${limit(k)}`)
    .join(' ')} END))`;
const fromOrders = `cod_orders c JOIN orders o ON o.id=c.order_id JOIN organizations s ON s.id=c.organization_id`;

const partFields = `p.id,p.kind,CASE WHEN p.numbered THEN p.part_number END AS "partNumber",p.numbered,p.description,m.name AS manufacturer,p.hidden_at IS NOT NULL AS hidden,p.added_by IS NOT NULL AND p.checked_at IS NULL AS unchecked`;
// A claim nobody has reviewed, by a shop that sells the part now.
const openClaims = `supplier_fitment f JOIN parts p ON p.id=f.part_id AND p.hidden_at IS NULL JOIN manufacturers m ON m.id=p.manufacturer_id
  WHERE EXISTS(SELECT 1 FROM supplier_offers o JOIN organizations s ON s.id=o.organization_id AND s.status='active' WHERE o.organization_id=f.organization_id AND o.part_id=f.part_id AND o.status='active')
   AND NOT EXISTS(SELECT 1 FROM fitment_evidence e WHERE e.part_id=f.part_id AND e.variant_id=f.variant_id AND e.active AND e.reviewed)`;
const unchecked = `parts p JOIN manufacturers m ON m.id=p.manufacturer_id WHERE p.added_by IS NOT NULL AND p.checked_at IS NULL AND p.hidden_at IS NULL`;
// Parts in orders that are still open come first: somebody is waiting for the answer.
const wanted = `(SELECT count(*)::int FROM order_lines l JOIN orders o ON o.id=l.order_id AND o.state='processing' JOIN inventory_reservations r ON r.id=l.reservation_id JOIN supplier_offers so ON so.id=r.offer_id WHERE so.part_id=p.id)`;
const PAGE = 50;

/**
 * The people who run the site. Everything asks `who` first, and to anyone else none of this exists. A change asks
 * again inside the database, in the same transaction, and is recorded there.
 *
 * Customers are promised that only their supplier sees their name, number, address and car, so nothing here
 * returns any of the four.
 */
export function createAdmin(client) {
  const rows = async (sql, args) => (await client.query(sql, args)).rows;
  const who = async ctx => {
    const [a] = await rows(
      `SELECT name FROM admins WHERE account_id=$1 AND revoked_at IS NULL AND expires_at>now()`,
      [ctx.accountId],
    );
    return a?.name ?? null;
  };
  const guarded =
    work =>
    async (ctx, ...rest) => {
      if (!(await who(ctx))) throw new ServiceError('NOT_FOUND', 404);
      return work(ctx, ...rest);
    };
  const change = async (sql, args, more = {}) => {
    try {
      return (await client.query(sql, args)).rows[0];
    } catch (e) {
      if (e.code === 'AP008') throw new ServiceError('ALREADY_EXISTS', 409, { id: e.detail });
      const known = {
        42501: ['NOT_FOUND', 404],
        P0002: ['NOT_FOUND', 404],
        40001: ['ADMIN_CONFLICT', 409],
        23503: ['UNKNOWN_REFERENCE', 422],
        ...more,
      }[e.code];
      if (known) throw new ServiceError(...known);
      throw e;
    }
  };
  return {
    who,
    async redeem(ctx, input) {
      const token = input?.token;
      if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token))
        throw new ServiceError('INVITE_UNAVAILABLE', 404);
      const r = await change('SELECT redeem_admin_invite($1,$2) AS name', [hashToken(token), ctx.accountId], {
        P0002: ['INVITE_UNAVAILABLE', 404],
      });
      return { name: r.name };
    },

    /** What waits, counted, and how the last seven days went. */
    overview: guarded(async ctx => {
      const [[counts], [week], name] = await Promise.all([
        rows(`SELECT (SELECT count(*)::int FROM ${fromOrders} WHERE ${late}) AS late,
          (SELECT count(*)::int FROM (SELECT f.part_id FROM ${openClaims} GROUP BY f.part_id) x) AS claims,
          (SELECT count(*)::int FROM ${unchecked}) AS fresh,
          (SELECT count(*)::int FROM missed_searches) AS missed,
          (SELECT count(*)::int FROM service_places p WHERE ${placesWaiting}) AS places,
          (SELECT count(*)::int FROM phone_errors) AS errors,
          (SELECT count(*)::int FROM organizations WHERE status='active') AS suppliers`),
        rows(`SELECT count(*)::int AS placed,count(*) FILTER (WHERE o.state='delivered')::int AS delivered,
          count(*) FILTER (WHERE o.state='cancelled')::int AS stopped,
          count(*) FILTER (WHERE o.state='processing' AND c.confirmed_at IS NULL AND ${since}<${limit('placed')})::int AS unanswered,
          (percentile_cont(0.9) WITHIN GROUP (ORDER BY extract(epoch FROM c.confirmed_at-c.placed_at)/60) FILTER (WHERE c.confirmed_at IS NOT NULL))::int AS "p90Minutes",
          (percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM c.confirmed_at-c.placed_at)/60) FILTER (WHERE c.confirmed_at IS NOT NULL))::int AS "answerMinutes"
         FROM cod_orders c JOIN orders o ON o.id=c.order_id WHERE c.placed_at>now()-interval '7 days'`),
        who(ctx),
      ]);
      return { name, waiting: counts, week };
    }),

    orders: guarded(async (_, query) => {
      const show = query.get('show') ?? 'late';
      const where = {
        late,
        open: `o.state IN ('processing','shipped')`,
        done: `o.state NOT IN ('processing','shipped')`,
      }[show];
      if (!where) throw new ServiceError('INVALID_FILTER', 400);
      const list = await rows(
        `SELECT o.id,o.state,o.version::int AS version,(SELECT e.step FROM cod_order_events e WHERE e.order_id=o.id ORDER BY e.version DESC LIMIT 1) AS step,
          ${stands} AS stands,${since} AS since,${late} AS late,c.placed_at AS "createdAt",l.quantity::int AS quantity,
          (l.quantity*l.unit_minor+coalesce(c.delivery_minor,0))::text AS "dueMinor",c.delivery_minor::text AS "deliveryMinor",
          so.condition,p.kind,CASE WHEN p.numbered THEN p.part_number END AS "partNumber",m.name AS manufacturer,
          s.id AS "supplierId",s.name AS supplier,s.phone AS "supplierPhone",s.status='active' AS "supplierActive"
         FROM ${fromOrders} JOIN order_lines l ON l.order_id=o.id JOIN inventory_reservations ir ON ir.id=l.reservation_id
         JOIN supplier_offers so ON so.id=ir.offer_id JOIN parts p ON p.id=so.part_id JOIN manufacturers m ON m.id=p.manufacturer_id
         WHERE ${where} ORDER BY ${show === 'done' ? `${since} DESC` : since},o.id LIMIT ${PAGE}`,
      );
      return list.map(names);
    }),
    closeOrder: guarded(async (ctx, id, input) => {
      uuid(id);
      if (!only(input, ['version']) || !Number.isInteger(input.version) || input.version < 0)
        throw new ServiceError('INVALID_STEP', 400);
      await change('SELECT close_cod_order($1,$2,$3)', [ctx.accountId, id, input.version]);
      return { id, step: 'closed' };
    }),

    /** `claims` and `new` are work to do; `hidden` is what was taken off; `q` finds any part. */
    parts: guarded(async (_, query) => {
      const show = query.get('show') ?? 'claims',
        q = (query.get('q') ?? '').trim();
      if (!['claims', 'new', 'hidden'].includes(show) || q.length > 80)
        throw new ServiceError('INVALID_FILTER', 400);
      if (q) {
        const found = await rows(
          `SELECT ${partFields} FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id
           WHERE p.kind=ANY($2::text[]) OR (p.numbered AND strpos(lower(p.part_number),lower($1))>0) OR strpos(lower(m.name),lower($1))>0
           ORDER BY p.kind,m.name,p.id LIMIT ${PAGE}`,
          [q, matchKinds(q)],
        );
        return { items: found.map(names), total: found.length };
      }
      const list = {
        claims: `SELECT ${partFields},count(DISTINCT f.variant_id)::int AS cars,count(DISTINCT f.organization_id)::int AS suppliers,${wanted} AS wanted,count(*) OVER()::int AS total
          FROM ${openClaims} GROUP BY p.id,m.name ORDER BY wanted DESC,min(f.created_at),p.id LIMIT ${PAGE}`,
        new: `SELECT ${partFields},${wanted} AS wanted,count(*) OVER()::int AS total FROM ${unchecked} ORDER BY wanted DESC,p.id LIMIT ${PAGE}`,
        hidden: `SELECT ${partFields},count(*) OVER()::int AS total FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id WHERE p.hidden_at IS NOT NULL ORDER BY p.hidden_at DESC,p.id LIMIT ${PAGE}`,
      }[show];
      const items = await rows(list);
      return { items: items.map(({ total: _, ...p }) => names(p)), total: items[0]?.total ?? 0 };
    }),
    part: guarded(async (_, id) => {
      const [[p], offers, claims, evidence] = await Promise.all([
        rows(
          `SELECT ${partFields},(SELECT name FROM organizations WHERE id=p.added_by) AS "addedBy" FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id WHERE p.id=$1`,
          [uuid(id)],
        ),
        rows(
          `SELECT s.id AS "supplierId",s.name AS supplier,o.condition,o.unit_minor::text AS "unitMinor",o.status FROM supplier_offers o JOIN organizations s ON s.id=o.organization_id
           WHERE o.part_id=$1 AND o.status IN ('active','paused') ORDER BY o.unit_minor,o.id`,
          [id],
        ),
        rows(
          `SELECT ${carFields},s.name AS supplier,EXISTS(SELECT 1 FROM fitment_evidence e WHERE e.part_id=f.part_id AND e.variant_id=f.variant_id AND e.active AND e.reviewed) AS reviewed
           FROM supplier_fitment f JOIN vehicle_variants v ON v.id=f.variant_id JOIN organizations s ON s.id=f.organization_id WHERE f.part_id=$1 ORDER BY s.name,v.make,v.model,v.model_year`,
          [id],
        ),
        rows(
          `SELECT ${carFields},e.status,e.source,e.revision FROM fitment_evidence e JOIN vehicle_variants v ON v.id=e.variant_id WHERE e.part_id=$1 AND e.active AND e.reviewed ORDER BY e.status DESC,e.source,v.make,v.model,v.model_year`,
          [id],
        ),
      ]);
      if (!p) throw new ServiceError('NOT_FOUND', 404);
      return { ...names(p), offers, claims, evidence };
    }),
    review: guarded(async (ctx, id, input) => {
      uuid(id);
      if (!only(input, ['cars', 'status', 'source'])) throw new ServiceError('INVALID_REVIEW', 400);
      const { status, source } = valid(checkReview(input));
      const r = await change('SELECT review_fitment($1,$2,$3,$4,$5) AS cars', [
        ctx.accountId,
        id,
        cars(input.cars),
        status,
        source,
      ]);
      return { id, cars: r.cars };
    }),
    retract: guarded(async (ctx, id, input) => {
      uuid(id);
      if (!only(input, ['cars'])) throw new ServiceError('INVALID_REVIEW', 400);
      const r = await change('SELECT retract_fitment($1,$2,$3) AS cars', [
        ctx.accountId,
        id,
        cars(input.cars),
      ]);
      return { id, cars: r.cars };
    }),
    savePart: guarded(async (ctx, id, input) => {
      uuid(id);
      if (!only(input, ['kind', 'maker', 'number', 'description', 'unnumbered']))
        throw new ServiceError('INVALID_REVIEW', 400);
      // Without a description the one that is there stays, in both languages if it has them.
      const { description = '--' } = input,
        { value, errors } = checkNewPart({ ...input, description }, kinds, 'used'),
        { kind, maker, number } = valid({ value, errors });
      await change(
        'SELECT save_part_details($1,$2,$3,$4,$5,$6)',
        [
          ctx.accountId,
          id,
          kind,
          maker,
          number ?? null,
          input.description === undefined ? null : value.description,
        ],
        { 22023: ['INVALID_NUMBER', 422] },
      );
      return { id };
    }),
    hidePart: guarded(async (ctx, id, input) => {
      uuid(id);
      if (!only(input, ['hidden']) || typeof input.hidden !== 'boolean')
        throw new ServiceError('INVALID_REVIEW', 400);
      await change('SELECT set_part_hidden($1,$2,$3)', [ctx.accountId, id, input.hidden]);
      return { id, hidden: input.hidden };
    }),

    suppliers: guarded(() =>
      rows(`SELECT s.id,s.name,s.phone,s.status,
        (SELECT count(*)::int FROM supplier_offers o WHERE o.organization_id=s.id AND o.status='active') AS parts,
        (SELECT count(*)::int FROM memberships d WHERE d.organization_id=s.id AND d.role='supplier') AS devices,
        x.open,x.late,x.done FROM organizations s
        LEFT JOIN LATERAL (SELECT count(*) FILTER (WHERE o.state IN ('processing','shipped'))::int AS open,count(*) FILTER (WHERE ${late})::int AS late,
          count(*) FILTER (WHERE o.state='delivered')::int AS done FROM cod_orders c JOIN orders o ON o.id=c.order_id WHERE c.organization_id=s.id) x ON true
        WHERE s.status IN ('active','suspended') ORDER BY x.late DESC,s.status,s.name,s.id LIMIT 500`),
    ),
    supplier: guarded(async (_, id) => {
      const [[s], devices] = await Promise.all([
        rows(
          `SELECT s.id,s.name,s.phone,s.status,(SELECT count(*)::int FROM supplier_offers o WHERE o.organization_id=s.id AND o.status='active') AS parts,
            count(o.id) FILTER (WHERE o.state IN ('processing','shipped'))::int AS open,count(o.id) FILTER (WHERE ${late})::int AS late,
            count(o.id) FILTER (WHERE o.state='delivered')::int AS done,
            count(o.id) FILTER (WHERE EXISTS(SELECT 1 FROM cod_order_events e WHERE e.order_id=o.id AND e.step IN ('declined','closed')))::int AS missed,
            (percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM c.confirmed_at-c.placed_at)/60) FILTER (WHERE c.confirmed_at IS NOT NULL))::int AS "answerMinutes"
           FROM organizations s LEFT JOIN cod_orders c ON c.organization_id=s.id LEFT JOIN orders o ON o.id=c.order_id WHERE s.id=$1 GROUP BY s.id`,
          [uuid(id)],
        ),
        rows(
          `SELECT d.account_id AS id,(SELECT max(i.used_at) FROM supplier_invites i WHERE i.used_by=d.account_id AND i.organization_id=d.organization_id) AS joined,
            EXISTS(SELECT 1 FROM push_subscriptions b WHERE b.account_id=d.account_id) AS alerts
           FROM memberships d WHERE d.organization_id=$1 AND d.role='supplier' ORDER BY joined DESC NULLS LAST,d.account_id LIMIT 50`,
          [id],
        ),
      ]);
      if (!s) throw new ServiceError('NOT_FOUND', 404);
      return { ...s, devices };
    }),
    addSupplier: guarded(async (ctx, input) => {
      if (!only(input, ['shopName', 'phone'])) throw new ServiceError('INVALID_REVIEW', 400);
      const { shopName, phone } = valid(checkSupplier(input)),
        id = randomUUID();
      await change('SELECT add_supplier($1,$2,$3,$4)', [ctx.accountId, id, shopName, phone ?? null]);
      return { id };
    }),
    /** The token is shown once. Only its digest is kept. */
    inviteSupplier: guarded(async (ctx, id) => {
      const token = newToken();
      const r = await change('SELECT invite_supplier($1,$2,$3) AS until', [
        ctx.accountId,
        uuid(id),
        hashToken(token),
      ]);
      return { token, expiresAt: r.until };
    }),
    supplierStatus: guarded(async (ctx, id, input) => {
      uuid(id);
      if (!only(input, ['status']) || !['active', 'suspended'].includes(input.status))
        throw new ServiceError('INVALID_REVIEW', 400);
      await change('SELECT set_supplier_status($1,$2,$3)', [ctx.accountId, id, input.status]);
      return { id, status: input.status };
    }),
    removeDevice: guarded(async (ctx, id, device) => {
      await change('SELECT remove_supplier_device($1,$2,$3)', [ctx.accountId, uuid(id), uuid(device)]);
      return { id };
    }),

    ...createAdminPlaces({ rows, guarded, change, valid, uuid }),

    searches: guarded(() =>
      rows(
        'SELECT term,times,last_at AS "lastAt" FROM missed_searches ORDER BY times DESC,last_at DESC LIMIT 200',
      ),
    ),
    forgetSearch: guarded(async (ctx, input) => {
      if (!only(input, ['term']) || typeof input.term !== 'string' || input.term.length > 40)
        throw new ServiceError('INVALID_REVIEW', 400);
      await change('SELECT forget_missed_search($1,$2)', [ctx.accountId, input.term]);
      return { term: input.term };
    }),

    errors: guarded(() =>
      rows(
        `SELECT encode(digest,'hex') AS id,message,place,release,times,last_at AS "lastAt" FROM phone_errors ORDER BY last_at DESC LIMIT 100`,
      ),
    ),
    settleError: guarded(async (ctx, input) => {
      if (!only(input, ['id']) || !/^[0-9a-f]{64}$/.test(input.id))
        throw new ServiceError('INVALID_REVIEW', 400);
      await change('SELECT settle_phone_error($1,$2)', [ctx.accountId, Buffer.from(input.id, 'hex')]);
      return { id: input.id };
    }),

    log: guarded(() =>
      rows(
        'SELECT id::text,actor_name AS who,action,subject_id AS "subjectId",detail,created_at AS at FROM admin_actions ORDER BY id DESC LIMIT 100',
      ),
    ),
    access: guarded(ctx =>
      rows(
        'SELECT account_id AS id,name,granted_at AS since,expires_at AS until,account_id=$1 AS mine FROM admins WHERE revoked_at IS NULL AND expires_at>now() ORDER BY granted_at',
        [ctx.accountId],
      ),
    ),
    revoke: guarded(async (ctx, id) => {
      await change('SELECT revoke_admin($1,$2)', [ctx.accountId, uuid(id)]);
      return { id };
    }),
  };
}
