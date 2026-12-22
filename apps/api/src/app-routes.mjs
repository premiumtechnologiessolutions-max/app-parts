import { createRoutes, withHeaders } from './http-routes.mjs';
import { createShop } from './shop.mjs';
import { createCustomer } from './customer.mjs';
import { createRoadsideRequest } from './roadside-request.mjs';
import { ServiceError } from './vehicle-service.mjs';

const browse = { name: 'browse', perMinute: 600 },
  write = { name: 'write', perMinute: 30 },
  scarce = { name: 'scarce', perMinute: 10 },
  // Per address, and charged only for a new device or an order whose form is right.
  newDevice = { name: 'device', perMinute: 30 },
  newOrder = { name: 'order', perMinute: 20 };

export function createAppRoutes({ client, sessions, authenticate, limit, demo = false }) {
  const shop = createShop(client),
    me = createCustomer(client),
    requestRoadside = createRoadsideRequest(client);
  return createRoutes({
    authenticate,
    limit,
    routes: [
      {
        method: 'GET',
        path: '/v1/shop/config',
        auth: false,
        limit: browse,
        handle: async ({ req }) => ({ demo, session: !!(await sessions.resolve(req.headers.cookie)) }),
      },
      { method: 'GET', path: '/v1/shop/vehicles', auth: false, limit: browse, handle: () => shop.vehicles() },
      {
        method: 'GET',
        path: '/v1/shop/parts',
        auth: false,
        limit: browse,
        handle: ({ query }) => shop.parts(query),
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
        handle: async ({ ctx }) => {
          const [garage, suppliers] = await Promise.all([me.garage(ctx), me.supplierOrganizations(ctx)]);
          return { garage, suppliers };
        },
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
      {
        method: 'POST',
        path: '/v1/supplier/orders/:id/advance',
        limit: write,
        handle: ({ ctx, params, body }) => me.advanceOrder(ctx, params.id, body),
      },
    ],
  });
}
