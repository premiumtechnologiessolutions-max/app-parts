import { randomUUID } from 'node:crypto';
import { ServiceError } from './vehicle-service.mjs';
import { isUuid } from './shop.mjs';
import { normalizeLebanesePhone } from '../../../packages/domain/src/phone.mjs';
import { kinds } from '../../../packages/domain/src/taxonomy.mjs';

export const governorates = Object.freeze([
  'beirut',
  'mount_lebanon',
  'keserwan_jbeil',
  'north',
  'akkar',
  'bekaa',
  'baalbek_hermel',
  'south',
  'nabatieh',
]);
const orderSelect = `SELECT o.id,o.state,o.version::int AS version,o.currency,o.created_at AS "createdAt",c.confirmed_at IS NOT NULL AS confirmed,
  l.quantity::int AS quantity,l.unit_minor::text AS "unitMinor",(l.quantity*l.unit_minor)::text AS "totalMinor",
  so.condition,p.id AS "partId",p.kind,p.part_number AS "partNumber",m.name AS manufacturer,s.name AS supplier,
  c.full_name AS "fullName",c.phone,c.governorate,c.address,c.note,
  (SELECT jsonb_agg(jsonb_build_object('step',e.step,'at',e.created_at) ORDER BY e.version) FROM cod_order_events e WHERE e.order_id=o.id) AS events
 FROM cod_orders c JOIN orders o ON o.id=c.order_id JOIN order_lines l ON l.order_id=o.id
 JOIN inventory_reservations ir ON ir.id=l.reservation_id JOIN supplier_offers so ON so.id=ir.offer_id
 JOIN parts p ON p.id=so.part_id JOIN manufacturers m ON m.id=p.manufacturer_id JOIN organizations s ON s.id=c.organization_id`;
const present = o => ({
  ...o,
  name: kinds[o.kind]
    ? { ar: kinds[o.kind].ar, en: kinds[o.kind].en }
    : { ar: o.partNumber, en: o.partNumber },
});
const only = (input, keys) =>
  input &&
  typeof input === 'object' &&
  !Array.isArray(input) &&
  Object.keys(input).every(k => keys.includes(k));
const text = (v, min, max) =>
  typeof v === 'string' && v.trim().length >= min && v.trim().length <= max ? v.trim() : null;

function translate(e, map) {
  if (map[e.code]) throw new ServiceError(...map[e.code]);
  throw e;
}

export function createCustomer(client) {
  return {
    async garage(ctx) {
      const r = await client.query(
        'SELECT v.id,v.nickname,v.variant_id AS "variantId",x.make,x.make_ar AS "makeAr",x.model,x.model_ar AS "modelAr",x.model_year AS year,x.engine_code AS engine,x.body FROM vehicles v JOIN vehicle_variants x ON x.id=v.variant_id WHERE v.owner_id=$1 AND v.archived_at IS NULL ORDER BY v.created_at DESC,v.id DESC LIMIT 20',
        [ctx.accountId],
      );
      return r.rows;
    },
    async supplierOrganizations(ctx) {
      const r = await client.query(
        "SELECT o.id,o.name FROM memberships m JOIN organizations o ON o.id=m.organization_id WHERE m.account_id=$1 AND m.role='supplier' AND o.status='active' ORDER BY o.name",
        [ctx.accountId],
      );
      return r.rows;
    },
    async removeVehicle(ctx, id) {
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      const r = await client.query(
        'UPDATE vehicles SET archived_at=now() WHERE id=$1 AND owner_id=$2 AND archived_at IS NULL RETURNING id',
        [id, ctx.accountId],
      );
      if (!r.rows[0]) throw new ServiceError('NOT_FOUND', 404);
      return r.rows[0];
    },
    async orders(ctx) {
      const r = await client.query(
        orderSelect + ' WHERE o.buyer_id=$1 ORDER BY o.created_at DESC,o.id DESC LIMIT 50',
        [ctx.accountId],
      );
      return r.rows.map(present);
    },
    async order(ctx, id) {
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      const r = await client.query(orderSelect + ' WHERE o.id=$1 AND o.buyer_id=$2', [id, ctx.accountId]);
      if (!r.rows[0]) throw new ServiceError('NOT_FOUND', 404);
      return present(r.rows[0]);
    },
    async placeOrder(ctx, input) {
      if (
        !only(input, [
          'requestId',
          'offerId',
          'quantity',
          'version',
          'fullName',
          'phone',
          'governorate',
          'address',
          'note',
        ]) ||
        !isUuid(input.requestId) ||
        !isUuid(input.offerId) ||
        !Number.isInteger(input.quantity) ||
        input.quantity < 1 ||
        input.quantity > 20 ||
        !Number.isInteger(input.version) ||
        input.version < 0 ||
        input.version > 2147483647
      )
        throw new ServiceError('INVALID_ORDER', 400);
      const fullName = text(input.fullName, 2, 80),
        phone = normalizeLebanesePhone(input.phone),
        address = text(input.address, 5, 300);
      if (!fullName) throw new ServiceError('INVALID_NAME', 422);
      if (!phone) throw new ServiceError('INVALID_PHONE', 422);
      if (!governorates.includes(input.governorate)) throw new ServiceError('INVALID_GOVERNORATE', 422);
      if (!address) throw new ServiceError('INVALID_ADDRESS', 422);
      const note = input.note == null || input.note === '' ? null : text(input.note, 1, 500);
      if (input.note && !note) throw new ServiceError('INVALID_NOTE', 422);
      try {
        const r = await client.query(
          'SELECT place_cod_order($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) AS id',
          [
            ctx.accountId,
            input.requestId,
            input.offerId,
            input.quantity,
            input.version,
            randomUUID(),
            randomUUID(),
            randomUUID(),
            fullName,
            phone,
            input.governorate,
            address,
            note,
          ],
        );
        return { id: r.rows[0].id };
      } catch (e) {
        translate(e, {
          42501: ['FORBIDDEN', 403],
          P0002: ['OFFER_UNAVAILABLE', 404],
          23503: ['OFFER_UNAVAILABLE', 404],
          40001: ['OFFER_CHANGED', 409],
          54000: ['TOO_MANY_OPEN_ORDERS', 409],
        });
      }
    },
    async cancelOrder(ctx, id) {
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      try {
        await client.query('SELECT cancel_cod_order($1,$2)', [ctx.accountId, id]);
        return { id, state: 'cancelled' };
      } catch (e) {
        translate(e, {
          42501: ['FORBIDDEN', 403],
          P0002: ['NOT_FOUND', 404],
          40001: ['ALREADY_CONFIRMED', 409],
        });
      }
    },
    async roadside(ctx) {
      const r = await client.query(
        'SELECT id,category,description,state,created_at AS "createdAt" FROM roadside_requests WHERE customer_id=$1 ORDER BY created_at DESC LIMIT 20',
        [ctx.accountId],
      );
      return r.rows;
    },
    async cancelRoadside(ctx, id) {
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      // Only before anyone is assigned; later stages have their own release workflow.
      const r = await client.query(
        "UPDATE roadside_requests SET state='cancelled',version=version+1 WHERE id=$1 AND customer_id=$2 AND state='requested' RETURNING id,state",
        [id, ctx.accountId],
      );
      if (!r.rows[0]) throw new ServiceError('REQUEST_CONFLICT', 409);
      return r.rows[0];
    },
    async supplierOrders(ctx) {
      const r = await client.query(
        orderSelect +
          " JOIN memberships me ON me.organization_id=c.organization_id AND me.account_id=$1 AND me.role='supplier' WHERE s.status='active' ORDER BY (o.state IN ('processing','shipped')) DESC,o.created_at DESC,o.id DESC LIMIT 100",
        [ctx.accountId],
      );
      return r.rows.map(present);
    },
    async advanceOrder(ctx, id, input) {
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      if (
        !only(input, ['step', 'version']) ||
        !['confirmed', 'shipped', 'delivered', 'declined'].includes(input.step) ||
        !Number.isInteger(input.version) ||
        input.version < 0
      )
        throw new ServiceError('INVALID_STEP', 400);
      try {
        await client.query('SELECT advance_cod_order($1,$2,$3,$4)', [
          ctx.accountId,
          id,
          input.version,
          input.step,
        ]);
        return { id, step: input.step };
      } catch (e) {
        translate(e, { P0002: ['NOT_FOUND', 404], 40001: ['ORDER_CONFLICT', 409] });
      }
    },
  };
}
