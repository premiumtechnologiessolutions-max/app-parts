import { cancelRoadside } from './roadside-request.mjs';
import { randomUUID } from 'node:crypto';
import { ServiceError } from './service-error.mjs';
import { isUuid } from './shop.mjs';
import { checkContact } from '../../../packages/domain/src/contact.mjs';
import { checkDelivery } from '../../../packages/domain/src/offer.mjs';
import { isMobile } from '../../../packages/domain/src/phone.mjs';
import { spendingNow } from './expenses.mjs';
import { carNow } from './car-book.mjs';
import { engines } from '../../../packages/domain/src/engine.mjs';
import { kinds } from '../../../packages/domain/src/taxonomy.mjs';

// The private garage key is only projected into buyer reads. An archived or transferred car must not be substituted.
const orderSelect = (buyer = false) => `SELECT ${
  buyer
    ? `v.id AS "vehicleId",CASE WHEN installed.id IS NOT NULL THEN jsonb_build_object(
      'on',to_char(installed.performed_at AT TIME ZONE 'Asia/Beirut','YYYY-MM-DD'),
      'costMinor',installed.cost_minor::text) END AS installation,`
    : ''
} o.id,o.state,o.version::int AS version,o.currency,o.created_at AS "createdAt",c.confirmed_at IS NOT NULL AS confirmed,
  c.agreed_at IS NOT NULL AS agreed,c.delivery_minor::text AS "deliveryMinor",(l.quantity*l.unit_minor+coalesce(c.delivery_minor,0))::text AS "dueMinor",
  CASE WHEN c.confirmed_at IS NOT NULL THEN s.phone END AS "supplierPhone",
  CASE WHEN x.id IS NOT NULL THEN jsonb_build_object('make',x.make,'makeAr',x.make_ar,'model',x.model,'modelAr',x.model_ar,'year',x.model_year,'engine',coalesce(nullif(x.engine_code,''),c.engine_said)) END AS car,
  l.quantity::int AS quantity,l.unit_minor::text AS "unitMinor",(l.quantity*l.unit_minor)::text AS "totalMinor",
  so.condition,p.id AS "partId",p.kind,CASE WHEN p.numbered THEN p.part_number END AS "partNumber",m.name AS manufacturer,s.name AS supplier,
  c.full_name AS "fullName",c.phone,c.governorate,c.address,c.note,
  EXISTS(SELECT 1 FROM proved_phones v WHERE v.account_id=o.buyer_id AND v.phone=c.phone) AS "phoneProved",
  (SELECT greatest(0,ceil(60-extract(epoch FROM now()-k.created_at)))::int FROM open_phone_codes k WHERE k.account_id=o.buyer_id AND k.phone=c.phone ORDER BY k.created_at DESC LIMIT 1) AS "codeAgain",
  (SELECT jsonb_agg(jsonb_build_object('step',e.step,'at',e.created_at) ORDER BY e.version) FROM cod_order_events e WHERE e.order_id=o.id) AS events
 FROM cod_orders c JOIN orders o ON o.id=c.order_id JOIN order_lines l ON l.order_id=o.id
 JOIN inventory_reservations ir ON ir.id=l.reservation_id JOIN supplier_offers so ON so.id=ir.offer_id
 JOIN parts p ON p.id=so.part_id JOIN manufacturers m ON m.id=p.manufacturer_id JOIN organizations s ON s.id=c.organization_id
 LEFT JOIN vehicle_variants x ON x.id=c.variant_id${
   buyer
     ? ` LEFT JOIN vehicles v ON v.id=c.selected_vehicle AND v.owner_id=o.buyer_id
        AND v.variant_id=c.variant_id AND v.archived_at IS NULL
       LEFT JOIN maintenance_records installed ON installed.vehicle_id=v.id AND installed.source_order=o.id`
     : ''
 }`;
const present = o => ({
  ...o,
  name: kinds[o.kind]
    ? { ar: kinds[o.kind].ar, en: kinds[o.kind].en }
    : { ar: o.partNumber ?? '', en: o.partNumber ?? '' },
});
const only = (input, keys) =>
  input &&
  typeof input === 'object' &&
  !Array.isArray(input) &&
  Object.keys(input).every(k => keys.includes(k));
function translate(e, map) {
  if (map[e.code]) throw ServiceError.fromTuple(map[e.code]);
  throw e;
}

/** `codes` says whether this site can send codes. Without it nobody is asked for one, or told that one is missing. */
export function createCustomer(client, { codes = false } = {}) {
  // Where the buyer stands with their number: proved, a code to type in, a landline, or nothing asked yet.
  const forBuyer = ({ phoneProved, codeAgain, ...o }) => ({
    ...present(o),
    proof: phoneProved
      ? 'proved'
      : !codes
        ? null
        : !isMobile(o.phone)
          ? 'landline'
          : codeAgain === null
            ? 'ask'
            : 'sent',
    codeAgain,
  });
  const forSupplier = ({ codeAgain: _, ...o }) => ({
    ...present(o),
    phoneProved: o.phoneProved || (codes ? false : null),
  });
  return {
    async garage(ctx) {
      const r = await client.query(
        'SELECT v.id,v.nickname,v.variant_id AS "variantId",x.make,x.make_ar AS "makeAr",x.model,x.model_ar AS "modelAr",x.model_year AS year,coalesce(nullif(x.engine_code,\'\'),v.engine_said) AS engine,x.body,x.profile,x.source,x.revision,(SELECT credit FROM vehicle_photos WHERE variant_id=x.id) AS credit,' +
          carNow +
          ',' +
          spendingNow +
          ' FROM vehicles v JOIN vehicle_variants x ON x.id=v.variant_id WHERE v.owner_id=$1 AND v.archived_at IS NULL ORDER BY v.created_at DESC,v.id DESC LIMIT 20',
        [ctx.accountId],
      );
      return r.rows;
    },
    async addVehicle(ctx, input) {
      if (!only(input, ['variantId', 'nickname', 'engine']) || !isUuid(input.variantId))
        throw new ServiceError('INVALID_VEHICLE', 400);
      const { nickname = null, engine = null } = input;
      if (
        nickname !== null &&
        (typeof nickname !== 'string' || !nickname.trim() || nickname.trim().length > 80)
      )
        throw new ServiceError('INVALID_NICKNAME', 400);
      if (engine !== null && !engines.includes(engine)) throw new ServiceError('INVALID_ENGINE', 400);
      const r = await client.query(
        `INSERT INTO vehicles(id,owner_id,variant_id,nickname,engine_said) SELECT $1,$2,id,$4,$5 FROM vehicle_variants
         WHERE id=$3 AND listed AND (SELECT count(*) FROM vehicles WHERE owner_id=$2 AND archived_at IS NULL)<20 RETURNING id,variant_id AS "variantId",nickname`,
        [randomUUID(), ctx.accountId, input.variantId, nickname?.trim() ?? null, engine],
      );
      if (r.rows[0]) return r.rows[0];
      const full = await client.query(
        'SELECT count(*)>=20 AS yes FROM vehicles WHERE owner_id=$1 AND archived_at IS NULL',
        [ctx.accountId],
      );
      throw full.rows[0]?.yes
        ? new ServiceError('GARAGE_FULL', 409)
        : new ServiceError('UNKNOWN_VARIANT', 422);
    },
    async supplierOrganizations(ctx) {
      const r = await client.query(
        "SELECT o.id,o.name,o.phone FROM memberships m JOIN organizations o ON o.id=m.organization_id WHERE m.account_id=$1 AND m.role='supplier' AND o.status='active' ORDER BY o.name",
        [ctx.accountId],
      );
      return r.rows;
    },
    /** Whether an order is under way, so that the home screen asks for orders only when there is one to show. */
    async ordering(ctx) {
      const r = await client.query(
        "SELECT EXISTS(SELECT 1 FROM orders o JOIN cod_orders c ON c.order_id=o.id WHERE o.buyer_id=$1 AND o.state IN ('processing','shipped')) AS yes",
        [ctx.accountId],
      );
      return r.rows[0].yes;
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
        // Keep outstanding decisions visible even after 50 newer completed orders.
        orderSelect(true) +
          ` WHERE o.buyer_id=$1 ORDER BY
        CASE WHEN o.state='processing' AND c.confirmed_at IS NOT NULL AND c.agreed_at IS NULL THEN 0
             WHEN o.state IN ('processing','shipped') THEN 1 ELSE 2 END,
        o.created_at DESC,o.id DESC LIMIT 50`,
        [ctx.accountId],
      );
      return r.rows.map(forBuyer);
    },
    async order(ctx, id) {
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      const r = await client.query(orderSelect(true) + ' WHERE o.id=$1 AND o.buyer_id=$2', [
        id,
        ctx.accountId,
      ]);
      if (!r.rows[0]) throw new ServiceError('NOT_FOUND', 404);
      return forBuyer(r.rows[0]);
    },
    /** `admit` runs once the form is right and before anything is written; it may refuse. */
    async placeOrder(ctx, input, admit = () => {}) {
      if (
        !only(input, [
          'requestId',
          'offerId',
          'quantity',
          'version',
          'variantId',
          'vehicleId',
          'fullName',
          'phone',
          'governorate',
          'address',
          'note',
        ]) ||
        !isUuid(input.requestId) ||
        !isUuid(input.offerId) ||
        (input.vehicleId !== undefined && (!isUuid(input.vehicleId) || !input.variantId)) ||
        (input.variantId !== undefined && !isUuid(input.variantId)) ||
        !Number.isInteger(input.quantity) ||
        input.quantity < 1 ||
        input.quantity > 20 ||
        !Number.isInteger(input.version) ||
        input.version < 0 ||
        input.version > 2147483647
      )
        throw new ServiceError('INVALID_ORDER', 400);
      const { value, errors } = checkContact(input);
      const [first] = Object.values(errors);
      if (first) throw new ServiceError(first, 422, errors);
      admit();
      try {
        const r = await client.query(
          'SELECT place_cod_order($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) AS id',
          [
            ctx.accountId,
            input.requestId,
            input.offerId,
            input.quantity,
            input.version,
            randomUUID(),
            randomUUID(),
            randomUUID(),
            value.fullName,
            value.phone,
            value.governorate,
            value.address,
            value.note,
            input.variantId ?? null,
            input.vehicleId ?? null,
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
          P0961: ['WRONG_FIT', 409],
          P0962: ['PICK_CAR', 409],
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
    /** The buyer accepts the part price plus the delivery fee, as they stood at `version`. */
    async agree(ctx, id, input) {
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      if (!only(input, ['version']) || !Number.isInteger(input.version) || input.version < 0)
        throw new ServiceError('INVALID_STEP', 400);
      try {
        await client.query('SELECT agree_cod_order($1,$2,$3)', [ctx.accountId, id, input.version]);
        return { id, step: 'agreed' };
      } catch (e) {
        translate(e, {
          42501: ['FORBIDDEN', 403],
          P0002: ['NOT_FOUND', 404],
          40001: ['TOTAL_CHANGED', 409],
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
    cancelRoadside: (ctx, id) => cancelRoadside(client, ctx, id),
    async supplierOrders(ctx) {
      const r = await client.query(
        orderSelect() +
          " JOIN memberships me ON me.organization_id=c.organization_id AND me.account_id=$1 AND me.role='supplier' WHERE s.status='active' ORDER BY (o.state IN ('processing','shipped')) DESC,o.created_at DESC,o.id DESC LIMIT 100",
        [ctx.accountId],
      );
      return r.rows.map(forSupplier);
    },
    async confirmOrder(ctx, id, input) {
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      if (!only(input, ['version', 'delivery']) || !Number.isInteger(input.version) || input.version < 0)
        throw new ServiceError('INVALID_STEP', 400);
      const fee = checkDelivery(input.delivery);
      if (fee === null) throw new ServiceError('INVALID_DELIVERY', 422);
      try {
        await client.query('SELECT confirm_cod_order($1,$2,$3,$4)', [ctx.accountId, id, input.version, fee]);
        return { id, step: 'confirmed' };
      } catch (e) {
        translate(e, {
          P0002: ['NOT_FOUND', 404],
          40001: ['ORDER_CONFLICT', 409],
          AP001: ['SHOP_PHONE_MISSING', 409],
        });
      }
    },
    async advanceOrder(ctx, id, input) {
      if (!isUuid(id)) throw new ServiceError('NOT_FOUND', 404);
      if (
        !only(input, ['step', 'version']) ||
        !['shipped', 'delivered', 'declined'].includes(input.step) ||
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
