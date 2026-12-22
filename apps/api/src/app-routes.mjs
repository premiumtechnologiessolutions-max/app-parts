import { createRoutes, withHeaders } from './http-routes.mjs';
import { createShop } from './shop.mjs';
import { createCustomer } from './customer.mjs';
import { createRoadsideRequest } from './roadside-request.mjs';
import { createSupplierDesk } from './supplier-desk.mjs';
import { createAdmin } from './admin.mjs';
import { createPushSubscriptions } from './push.mjs';
import { createPhoneCodes } from './phone-codes.mjs';
import { ServiceError } from './vehicle-service.mjs';

const browse = { name: 'browse', perMinute: 600 },
  write = { name: 'write', perMinute: 30 },
  scarce = { name: 'scarce', perMinute: 10 },
  // Per address, and charged only for a new device or an order whose form is right.
  newDevice = { name: 'device', perMinute: 30 },
  newOrder = { name: 'order', perMinute: 20 },
  newCode = { name: 'code', perMinute: 20 },
  newMiss = { name: 'miss', perMinute: 10 };

export function createAppRoutes({
  client,
  sessions,
  authenticate,
  limit,
  demo = false,
  push = null,
  codes = null,
  logger,
}) {
  const shop = createShop(client),
    me = createCustomer(client, { codes: !!codes }),
    phones = createPhoneCodes(client, { send: codes, logger }),
    desk = createSupplierDesk(client),
    admin = createAdmin(client),
    devices = createPushSubscriptions(client, push ?? {}),
    requestRoadside = createRoadsideRequest(client);
  const mine = async ctx => {
    const [garage, suppliers, name, ordering] = await Promise.all([
      me.garage(ctx),
      me.supplierOrganizations(ctx),
      admin.who(ctx),
      me.ordering(ctx),
    ]);
    return { garage, suppliers, admin: name, ordering };
  };
  return createRoutes({
    authenticate,
    limit,
    routes: [
      {
        method: 'GET',
        path: '/v1/shop/config',
        auth: false,
        limit: browse,
        // Everything the first screen needs to know, in one answer. `me` is null on a device without a session.
        handle: async ({ req }) => {
          const ctx = await sessions.resolve(req.headers.cookie);
          return { demo, pushKey: push?.vapid.publicKey ?? null, me: ctx && (await mine(ctx)) };
        },
      },
      { method: 'GET', path: '/v1/shop/vehicles', auth: false, limit: browse, handle: () => shop.vehicles() },
      {
        method: 'GET',
        path: '/v1/shop/vehicles/years',
        auth: false,
        limit: browse,
        handle: ({ query }) => shop.years(query),
      },
      {
        method: 'GET',
        path: '/v1/shop/stock',
        auth: false,
        limit: browse,
        handle: ({ query }) => shop.stock(query),
      },
      {
        method: 'GET',
        path: '/v1/shop/parts',
        auth: false,
        limit: browse,
        handle: async ({ query, guard }) => {
          const found = await shop.parts(query);
          if (!found.items.length)
            // The count is for us. A customer's search never fails or changes because of it.
            await shop
              .noteMiss(query, () => guard(newMiss))
              .catch(e => {
                if (!(e instanceof ServiceError))
                  logger?.error({ code: 'MISS_NOT_NOTED', sqlState: e?.code });
              });
          return found;
        },
      },
      {
        method: 'GET',
        path: '/v1/shop/parts/:id',
        auth: false,
        limit: browse,
        handle: ({ params, query }) => shop.part(params.id, query),
      },

      {
        method: 'POST',
        path: '/v1/session',
        auth: false,
        body: false,
        limit: browse,
        status: 201,
        handle: async ({ req, guard }) => {
          if (req.headers['x-app-parts'] !== '1') throw new ServiceError('CROSS_SITE_REQUEST', 403);
          if (await sessions.resolve(req.headers.cookie)) return { started: false };
          guard(newDevice);
          return withHeaders(await sessions.start(), { started: true });
        },
      },
      {
        method: 'GET',
        path: '/v1/me',
        limit: browse,
        handle: ({ ctx }) => mine(ctx),
      },
      {
        method: 'DELETE',
        path: '/v1/me/vehicles/:id',
        limit: write,
        handle: ({ ctx, params }) => me.removeVehicle(ctx, params.id),
      },
      { method: 'GET', path: '/v1/me/orders', limit: browse, handle: ({ ctx }) => me.orders(ctx) },
      {
        method: 'POST',
        path: '/v1/me/orders',
        limit: write,
        status: 201,
        handle: ({ ctx, body, guard }) => me.placeOrder(ctx, body, () => guard(newOrder)),
      },
      {
        method: 'GET',
        path: '/v1/me/orders/:id',
        limit: browse,
        handle: ({ ctx, params }) => me.order(ctx, params.id),
      },
      {
        method: 'POST',
        path: '/v1/me/orders/:id/cancel',
        body: false,
        limit: write,
        handle: ({ ctx, params }) => me.cancelOrder(ctx, params.id),
      },
      {
        method: 'POST',
        path: '/v1/me/orders/:id/agree',
        limit: write,
        handle: ({ ctx, params, body }) => me.agree(ctx, params.id, body),
      },
      {
        method: 'PUT',
        path: '/v1/me/orders/:id/phone',
        limit: write,
        handle: ({ ctx, params, body }) => phones.change(ctx, params.id, body),
      },
      // Absent until a company that delivers codes is connected, and then nothing asks for one.
      ...(codes
        ? [
            {
              method: 'POST',
              path: '/v1/me/orders/:id/code',
              limit: write,
              handle: ({ ctx, params, body, guard }) =>
                phones.ask(ctx, params.id, body, () => guard(newCode)),
            },
            {
              method: 'POST',
              path: '/v1/me/orders/:id/code/check',
              limit: write,
              handle: ({ ctx, params, body }) => phones.check(ctx, params.id, body),
            },
          ]
        : []),
      ...(push
        ? [
            {
              method: 'POST',
              path: '/v1/me/push',
              limit: write,
              handle: ({ ctx, body }) => devices.save(ctx, body),
            },
            {
              method: 'POST',
              path: '/v1/me/push/off',
              limit: write,
              handle: ({ ctx, body }) => devices.remove(ctx, body),
            },
          ]
        : []),
      { method: 'GET', path: '/v1/me/roadside', limit: browse, handle: ({ ctx }) => me.roadside(ctx) },
      {
        method: 'POST',
        path: '/v1/me/roadside',
        limit: scarce,
        limitBy: 'address',
        status: 201,
        handle: async ({ ctx, body }) => {
          try {
            return await requestRoadside(ctx, body);
          } catch (e) {
            if (e instanceof ServiceError) throw new ServiceError(e.code.toUpperCase(), e.status);
            throw e;
          }
        },
      },
      {
        method: 'POST',
        path: '/v1/me/roadside/:id/cancel',
        body: false,
        limit: write,
        handle: ({ ctx, params }) => me.cancelRoadside(ctx, params.id),
      },

      {
        method: 'POST',
        path: '/v1/supplier/invites/redeem',
        limit: scarce,
        limitBy: 'address',
        handle: ({ ctx, body }) => sessions.redeemInvite(ctx, body?.token),
      },
      {
        method: 'GET',
        path: '/v1/supplier/orders',
        limit: browse,
        handle: ({ ctx }) => me.supplierOrders(ctx),
      },
      { method: 'GET', path: '/v1/supplier/waiting', limit: browse, handle: ({ ctx }) => desk.waiting(ctx) },
      {
        method: 'POST',
        path: '/v1/supplier/orders/:id/confirm',
        limit: write,
        handle: ({ ctx, params, body }) => me.confirmOrder(ctx, params.id, body),
      },
      {
        method: 'PUT',
        path: '/v1/supplier/shops/:id',
        limit: write,
        handle: ({ ctx, params, body }) => desk.setPhone(ctx, params.id, body),
      },
      {
        method: 'POST',
        path: '/v1/supplier/shops/:id/devices',
        body: false,
        limit: write,
        status: 201,
        handle: ({ ctx, params }) => desk.addDevice(ctx, params.id),
      },
      { method: 'GET', path: '/v1/supplier/offers', limit: browse, handle: ({ ctx }) => desk.offers(ctx) },
      {
        method: 'POST',
        path: '/v1/supplier/offers',
        limit: write,
        status: 201,
        handle: ({ ctx, body }) => desk.publish(ctx, body),
      },
      {
        method: 'GET',
        path: '/v1/supplier/offers/:id',
        limit: browse,
        handle: ({ ctx, params }) => desk.offer(ctx, params.id),
      },
      {
        method: 'PUT',
        path: '/v1/supplier/offers/:id',
        limit: write,
        handle: ({ ctx, params, body }) => desk.save(ctx, params.id, body),
      },
      {
        method: 'POST',
        path: '/v1/supplier/offers/:id/status',
        limit: write,
        handle: ({ ctx, params, body }) => desk.setStatus(ctx, params.id, body),
      },
      {
        method: 'POST',
        path: '/v1/supplier/orders/:id/advance',
        limit: write,
        handle: ({ ctx, params, body }) => me.advanceOrder(ctx, params.id, body),
      },

      // Anyone who is not an admin gets the same 404 as for an address that does not exist.
      {
        method: 'POST',
        path: '/v1/admin/redeem',
        limit: scarce,
        limitBy: 'address',
        handle: ({ ctx, body }) => admin.redeem(ctx, body),
      },
      ...[
        ['', ({ ctx }) => admin.overview(ctx)],
        ['/orders', ({ ctx, query }) => admin.orders(ctx, query)],
        ['/parts', ({ ctx, query }) => admin.parts(ctx, query)],
        ['/parts/:id', ({ ctx, params }) => admin.part(ctx, params.id)],
        ['/suppliers', ({ ctx }) => admin.suppliers(ctx)],
        ['/suppliers/:id', ({ ctx, params }) => admin.supplier(ctx, params.id)],
        ['/searches', ({ ctx }) => admin.searches(ctx)],
        ['/log', ({ ctx }) => admin.log(ctx)],
        ['/access', ({ ctx }) => admin.access(ctx)],
      ].map(([path, handle]) => ({ method: 'GET', path: '/v1/admin' + path, limit: browse, handle })),
      ...[
        ['POST', '/orders/:id/close', ({ ctx, params, body }) => admin.closeOrder(ctx, params.id, body)],
        ['POST', '/parts/:id/fitment', ({ ctx, params, body }) => admin.review(ctx, params.id, body)],
        ['POST', '/parts/:id/retract', ({ ctx, params, body }) => admin.retract(ctx, params.id, body)],
        ['PUT', '/parts/:id', ({ ctx, params, body }) => admin.savePart(ctx, params.id, body)],
        ['POST', '/parts/:id/hidden', ({ ctx, params, body }) => admin.hidePart(ctx, params.id, body)],
        ['POST', '/suppliers', ({ ctx, body }) => admin.addSupplier(ctx, body)],
        [
          'POST',
          '/suppliers/:id/status',
          ({ ctx, params, body }) => admin.supplierStatus(ctx, params.id, body),
        ],
        ['POST', '/searches/forget', ({ ctx, body }) => admin.forgetSearch(ctx, body)],
      ].map(([method, path, handle]) => ({ method, path: '/v1/admin' + path, limit: write, handle })),
      ...[
        ['POST', '/suppliers/:id/invite', ({ ctx, params }) => admin.inviteSupplier(ctx, params.id)],
        [
          'DELETE',
          '/suppliers/:id/devices/:device',
          ({ ctx, params }) => admin.removeDevice(ctx, params.id, params.device),
        ],
        ['DELETE', '/access/:id', ({ ctx, params }) => admin.revoke(ctx, params.id)],
      ].map(([method, path, handle]) => ({
        method,
        path: '/v1/admin' + path,
        body: false,
        limit: write,
        handle,
      })),
    ],
  });
}
