import { randomUUID } from 'node:crypto';
import { ServiceError } from './service-error.mjs';
import { isUuid, carFields } from './shop.mjs';
import { deviceCode, hashToken } from './session.mjs';
import { normalizeLebanesePhone } from '../../../packages/domain/src/phone.mjs';
import { kinds } from '../../../packages/domain/src/taxonomy.mjs';
import { checkOffer, checkNewPart, conditions, maxCars } from '../../../packages/domain/src/offer.mjs';

const allowed = (input, keys) =>
  !!input &&
  typeof input === 'object' &&
  !Array.isArray(input) &&
  Object.keys(input).every(k => keys.includes(k));
const cars = list => (Array.isArray(list) && list.length <= maxCars && list.every(isUuid) ? list : null);
const version = v => Number.isInteger(v) && v >= 0 && v <= 2147483647;
function refuse(e, map) {
  if (map[e.code]) throw ServiceError.fromTuple(map[e.code]);
  throw e;
}
const check = ({ value, errors }) => {
  const [first] = Object.values(errors);
  if (first) throw new ServiceError(first, 422, errors);
  return value;
};

const offerSelect = `SELECT o.id,o.version,o.status,o.condition,o.unit_minor::text AS "unitMinor",i.on_hand::int AS "onHand",i.reserved::int AS reserved,
  o.organization_id AS "organizationId",s.name AS supplier,p.id AS "partId",p.kind,CASE WHEN p.numbered THEN p.part_number END AS "partNumber",p.description,m.name AS manufacturer,
  (SELECT count(*)::int FROM supplier_fitment f WHERE f.organization_id=o.organization_id AND f.part_id=o.part_id) AS cars
 FROM memberships me JOIN organizations s ON s.id=me.organization_id AND s.status='active' JOIN supplier_offers o ON o.organization_id=s.id
 JOIN inventory i ON i.offer_id=o.id JOIN parts p ON p.id=o.part_id JOIN manufacturers m ON m.id=p.manufacturer_id
 WHERE me.account_id=$1 AND me.role='supplier' AND o.currency='USD' AND o.status IN ('active','paused')`;
const present = o => ({
  ...o,
  name: kinds[o.kind]
    ? { ar: kinds[o.kind].ar, en: kinds[o.kind].en }
    : { ar: o.partNumber ?? '', en: o.partNumber ?? '' },
});

/** What a supplier runs their shop with: contact, devices, parts for sale. */
export function createSupplierDesk(client) {
  return {
    /** Cheap enough to ask every few seconds. `stamp` changes whenever any open order does. */
    async waiting(ctx) {
      const r = await client.query(
        `SELECT count(*) FILTER (WHERE o.state='processing' AND c.confirmed_at IS NULL)::int AS count,
          max(c.placed_at) FILTER (WHERE o.state='processing' AND c.confirmed_at IS NULL) AS newest,
          count(*)||'.'||coalesce(sum(o.version),0)||'.'||count(v.phone) AS stamp
         FROM memberships m JOIN organizations s ON s.id=m.organization_id AND s.status='active' JOIN cod_orders c ON c.organization_id=s.id JOIN orders o ON o.id=c.order_id
         LEFT JOIN proved_phones v ON v.account_id=o.buyer_id AND v.phone=c.phone
         WHERE m.account_id=$1 AND m.role='supplier' AND c.placed_at>now()-interval '60 days'`,
        [ctx.accountId],
      );
      return r.rows[0];
    },
    async setPhone(ctx, org, input) {
      if (!isUuid(org)) throw new ServiceError('NOT_FOUND', 404);
      const phone = allowed(input, ['phone']) ? normalizeLebanesePhone(input.phone) : null;
      if (!phone) throw new ServiceError('INVALID_PHONE', 422, { shopPhone: 'INVALID_PHONE' });
      const r = await client.query(
        'UPDATE organizations SET phone=$1 WHERE id=$2 AND acts_for_supplier($3,$2) RETURNING phone',
        [phone, org, ctx.accountId],
      );
      if (!r.rows[0]) throw new ServiceError('NOT_FOUND', 404);
      return r.rows[0];
    },
    /** A short code that lets one more device in. An app on an iPhone's home screen may need its own. */
    async addDevice(ctx, org) {
      if (!isUuid(org)) throw new ServiceError('NOT_FOUND', 404);
      const code = deviceCode();
      const r = await client.query(
        'INSERT INTO supplier_invites(token_hash,organization_id,expires_at) SELECT $1,$2,now()+interval \'15 minutes\' WHERE acts_for_supplier($3,$2) RETURNING expires_at AS "expiresAt"',
        [hashToken(code), org, ctx.accountId],
      );
      if (!r.rows[0]) throw new ServiceError('NOT_FOUND', 404);
      return { code, ...r.rows[0] };
    },
    async offers(ctx) {
      const r = await client.query(offerSelect + ' ORDER BY o.updated_at DESC,o.id LIMIT 500', [
        ctx.accountId,
      ]);
      return r.rows.map(present);
    },
    async offer(ctx, id) {
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      const r = await client.query(offerSelect + ' AND o.id=$2', [ctx.accountId, id]);
      if (!r.rows[0]) throw new ServiceError('NOT_FOUND', 404);
      const o = r.rows[0];
      const said = await client.query(
        `SELECT ${carFields},v.profile,EXISTS(SELECT 1 FROM fitment_evidence e WHERE e.part_id=f.part_id AND e.variant_id=f.variant_id AND e.active AND e.reviewed AND e.status='incompatible') AS "ruledOut"
         FROM supplier_fitment f JOIN vehicle_variants v ON v.id=f.variant_id WHERE f.organization_id=$1 AND f.part_id=$2 ORDER BY v.make,v.model,v.model_year,v.id`,
        [o.organizationId, o.partId],
      );
      return {
        ...present(o),
        fits: said.rows,
        fitRevision: said.rows.map(row => row.id),
      };
    },
    /** Puts a part on sale: one from the catalogue (`partId`) or one the supplier describes (`part`). */
    async publish(ctx, input) {
      const fits = cars(input?.fits);
      if (
        !allowed(input, ['organizationId', 'partId', 'part', 'condition', 'price', 'stock', 'fits']) ||
        !isUuid(input.organizationId) ||
        !conditions.includes(input.condition) ||
        !fits ||
        (input.part ? input.partId !== undefined || typeof input.part !== 'object' : !isUuid(input.partId))
      )
        throw new ServiceError('INVALID_OFFER', 400);
      const offer = checkOffer(input),
        part = input.part ? checkNewPart(input.part, kinds, input.condition) : { value: {}, errors: {} };
      const { price, stock, kind, maker, number, description } = check({
        value: { ...part.value, ...offer.value },
        errors: { ...part.errors, ...offer.errors },
      });
      try {
        const r = await client.query(
          'SELECT publish_supplier_offer($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) AS id',
          [
            randomUUID(),
            ctx.accountId,
            input.organizationId,
            input.partId ?? null,
            kind ?? null,
            maker ?? null,
            number ?? null,
            description ?? null,
            input.condition,
            price,
            stock,
            fits,
          ],
        );
        return { id: r.rows[0].id };
      } catch (e) {
        // The screen goes to the offer that is already there, which also makes a repeated press harmless.
        if (e.code === 'AP002') throw new ServiceError('ALREADY_LISTED', 409, { offerId: e.detail });
        refuse(e, {
          AP007: ['PART_HIDDEN', 409],
          42501: ['FORBIDDEN', 403],
          22023: ['INVALID_OFFER', 400],
          23503: ['UNKNOWN_REFERENCE', 422],
        });
      }
    },
    async save(ctx, id, input) {
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      const fits = cars(input?.fits);
      if (
        !allowed(input, ['version', 'seen', 'price', 'stock', 'fits', 'fitRevision']) ||
        (input.fitRevision !== undefined && !cars(input.fitRevision)) ||
        !version(input.version) ||
        !version(input.seen) ||
        !fits
      )
        throw new ServiceError('INVALID_OFFER', 400);
      const { price, stock } = check(checkOffer(input));
      try {
        const r = await client.query('SELECT save_supplier_offer($1,$2,$3,$4,$5,$6,$7,$8) AS version', [
          ctx.accountId,
          id,
          input.version,
          price,
          stock,
          input.seen,
          fits,
          input.fitRevision ?? null,
        ]);
        return { id, version: r.rows[0].version };
      } catch (e) {
        if (e.code === 'AP003') throw new ServiceError('STOCK_RESERVED', 422, { stock: 'STOCK_RESERVED' });
        refuse(e, {
          P0002: ['NOT_FOUND', 404],
          23503: ['UNKNOWN_REFERENCE', 422],
          40001: ['OFFER_CONFLICT', 409],
        });
      }
    },
    async setStatus(ctx, id, input) {
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      if (
        !allowed(input, ['version', 'status']) ||
        !version(input.version) ||
        !['active', 'paused', 'withdrawn'].includes(input.status)
      )
        throw new ServiceError('INVALID_OFFER', 400);
      try {
        const r = await client.query(
          'SELECT change_offer_status($1,(SELECT organization_id FROM supplier_offers WHERE id=$2),$2,$3,$4) AS version',
          [ctx.accountId, id, input.version, input.status],
        );
        return { id, status: input.status, version: r.rows[0].version };
      } catch (e) {
        refuse(e, {
          AP007: ['PART_HIDDEN', 409],
          42501: ['NOT_FOUND', 404],
          P0002: ['NOT_FOUND', 404],
          40001: ['OFFER_CONFLICT', 409],
        });
      }
    },
  };
}
