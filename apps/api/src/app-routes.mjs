import { requestRoutes } from './part-requests.mjs';
import { operationRoutes } from './operations.mjs';
import { visits } from './visits.mjs';
import { orderSupport } from './order-support.mjs';
import { market } from '../../../packages/domain/src/market.mjs';
import { asFile, createRoutes, withHeaders } from './http-routes.mjs';
import { createShop } from './shop.mjs';
import { insurance } from './insurance.mjs';
import { createCustomer } from './customer.mjs';
import { createSupplierDesk } from './supplier-desk.mjs';
import { createPhoneErrors } from './phone-errors.mjs';
import { createCarBook } from './car-book.mjs';
import { createPlaces } from './places.mjs';
import { createAdmin } from './admin.mjs';
import { createPushSubscriptions } from './push.mjs';
import { createPhoneCodes } from './phone-codes.mjs';
import { ServiceError } from './service-error.mjs';

const browse = { name: 'browse', perMinute: 600 },
  write = { name: 'write', perMinute: 30 },
  scarce = { name: 'scarce', perMinute: 10 },
  // Per address, and charged only for a new device or an order whose form is right.
  newDevice = { name: 'device', perMinute: 30 },
  newOrder = { name: 'order', perMinute: 20 },
  newCode = { name: 'code', perMinute: 20 },
  newMiss = { name: 'miss', perMinute: 10 },
  oops = { name: 'oops', perMinute: 10 };

export function createAppRoutes({
  client,
  sessions,
  authenticate,
  limit,
  demo = false,
  staff = null,
  push = null,
  codes = null,
  logger,
  shop = createShop(client),
  book = createCarBook(client),
  heads,
  originOf,
}) {
  const insurers = insurance(client);
  const me = createCustomer(client, { codes: !!codes }),
    phones = createPhoneCodes(client, { send: codes, logger }),
    places = createPlaces(client),
    appointments = visits(client),
    phoneErrors = createPhoneErrors(client, { logger }),
    desk = createSupplierDesk(client),
    admin = createAdmin(client),
    support = orderSupport(client, admin),
    devices = createPushSubscriptions(client, push ?? {});
  const mine = async ctx => {
    const [garage, suppliers, name, ordering] = await Promise.all([
      me.garage(ctx),
      me.supplierOrganizations(ctx),
      admin.who(ctx),
      me.ordering(ctx),
    ]);
    return { garage, suppliers, admin: name, ordering };
  };
  // An order, a supplier or an admin may change what is for sale, also when the change is refused halfway.
  const changesStock = r => r.method !== 'GET' && /^\/v1\/(supplier|admin|me\/orders)/.test(r.path);
  const thenForget = handle => async args => {
    try {
      return await handle(args);
    } finally {
      shop.changed();
    }
  };
  const accessPath = '/v1/admin/staff-session';
  const protect = r => {
    let handle = changesStock(r) ? thenForget(r.handle) : r.handle;
    if (
      staff &&
      /^\/v1\/admin(?:\/|$)/.test(r.path) &&
      r.path !== '/v1/admin/redeem' &&
      r.path !== accessPath
    ) {
      const run = handle;
      handle = async args => {
        await staff.authorize(args, r.path.split('/')[3]);
        return run(args);
      };
    }
    return { ...r, handle };
  };
  return createRoutes({
    authenticate,
    limit,
    routes: [
      {
        method: 'GET',
        path: accessPath,
        limit: browse,
        handle: async args => {
          if (staff) return staff.session(args);
          if (!(await admin.who(args.ctx))) throw new ServiceError('NOT_FOUND', 404);
          return { status: 'open', scope: 'full' };
        },
      },
      {
        method: 'POST',
        path: accessPath,
        limit: scarce,
        handle: args => {
          if (!staff) throw new ServiceError('NOT_FOUND', 404);
          return staff.verify(args);
        },
      },
      ...operationRoutes(client, browse, scarce),
      ...requestRoutes(client, browse, scarce),
      {
        method: 'GET',
        path: '/v1/shop/config',
        auth: false,
        limit: browse,
        // Everything the first screen needs to know, in one answer. `me` is null on a device without a session.
        handle: async ({ req }) => {
          const ctx = await sessions.resolve(req.headers.cookie);
          const said = {
              market: market.code,
              demo,
              pushKey: push?.vapid.publicKey ?? null,
              me: ctx && (await mine(ctx)),
            },
            renewed = ctx && (await sessions.renew(req.headers.cookie));
          return renewed ? withHeaders(renewed, said) : said;
        },
      },
      {
        method: 'GET',
        path: '/robots.txt',
        auth: false,
        limit: browse,
        handle: ({ req }) => asFile('text/plain; charset=utf-8', heads.robots(originOf(req), demo)),
      },
      {
        method: 'GET',
        path: '/sitemap.xml',
        auth: false,
        limit: browse,
        handle: async ({ req }) =>
          asFile('application/xml; charset=utf-8', await heads.sitemap(originOf(req))),
      },
      {
        method: 'GET',
        path: '/v1/shop/ratings',
        auth: false,
        limit: browse,
        handle: async ({ req }) => insurers.ratings(await sessions.resolve(req.headers.cookie)),
      },
      {
        method: 'POST',
        path: '/v1/me/ratings',
        limit: scarce,
        handle: ({ ctx, body }) => insurers.rate(ctx, body),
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
          if (!found.items.length && found.page === 1)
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
        method: 'GET',
        path: '/v1/shop/places',
        auth: false,
        limit: browse,
        handle: ({ query }) => places.list(query),
      },
      {
        method: 'GET',
        path: '/v1/shop/places/:id/slots',
        auth: false,
        limit: browse,
        handle: ({ params, query }) => appointments.openings(params.id, query),
      },
      {
        method: 'POST',
        path: '/v1/errors',
        auth: false,
        limit: oops,
        status: 201,
        handle: ({ req, body }) => {
          if (req.headers['x-app-parts'] !== '1') throw new ServiceError('CROSS_SITE_REQUEST', 403);
          return phoneErrors.note(body);
        },
      },
      // A car's history, for whoever its owner sent the link to.
      {
        method: 'GET',
        path: '/v1/shop/history/:token',
        auth: false,
        limit: browse,
        handle: ({ params }) => book.shared(params.token),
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
        method: 'POST',
        path: '/v1/session/join',
        auth: false,
        limit: scarce,
        handle: async ({ req, body }) => {
          if (req.headers['x-app-parts'] !== '1') throw new ServiceError('CROSS_SITE_REQUEST', 403);
          return withHeaders(await sessions.join(req.headers.cookie, body?.code), { joined: true });
        },
      },
      {
        method: 'POST',
        path: '/v1/me/devices',
        body: false,
        limit: scarce,
        status: 201,
        handle: ({ ctx }) => sessions.makeCode(ctx),
      },
      {
        method: 'GET',
        path: '/v1/me',
        limit: browse,
        handle: ({ ctx }) => mine(ctx),
      },
      {
        method: 'POST',
        path: '/v1/me/vehicles',
        limit: write,
        status: 201,
        handle: ({ ctx, body }) => me.addVehicle(ctx, body),
      },
      {
        method: 'DELETE',
        path: '/v1/me/vehicles/:id',
        limit: write,
        handle: ({ ctx, params }) => me.removeVehicle(ctx, params.id),
      },
      ...[
        ['GET', '', ({ ctx, params }) => book.book(ctx, params.id)],
        ['GET', '/expenses', ({ ctx, params, query }) => book.expenses(ctx, params.id, query)],
        ['POST', '/expenses', ({ ctx, params, body }) => book.addExpense(ctx, params.id, body)],
        [
          'DELETE',
          '/expenses/:expense',
          ({ ctx, params }) => book.removeExpense(ctx, params.id, params.expense),
        ],
        ['POST', '/entries', ({ ctx, params, body }) => book.addEntry(ctx, params.id, body)],
        ['PUT', '/reminders', ({ ctx, params, body }) => book.setReminder(ctx, params.id, body)],
        ['PUT', '/odometer', ({ ctx, params, body }) => book.setOdometer(ctx, params.id, body)],
        ['POST', '/share', ({ ctx, params }) => book.share(ctx, params.id), false],
        ['DELETE', '/share', ({ ctx, params }) => book.unshare(ctx, params.id)],
        ['DELETE', '/entries/:entry', ({ ctx, params }) => book.removeEntry(ctx, params.id, params.entry)],
        [
          'DELETE',
          '/reminders/:reminder',
          ({ ctx, params }) => book.removeReminder(ctx, params.id, params.reminder),
        ],
        [
          'GET',
          '/reminders.ics',
          async ({ ctx, params, query }) =>
            asFile(
              'text/calendar; charset=utf-8',
              await book.calendar(ctx, params.id, query.get('lang') === 'en' ? 'en' : 'ar'),
            ),
        ],
      ].map(([method, path, handle, body]) => ({
        method,
        path: '/v1/me/cars/:id' + path,
        limit: method === 'GET' ? browse : write,
        body,
        handle,
      })),
      { method: 'GET', path: '/v1/me/people', limit: browse, handle: ({ ctx }) => places.people(ctx) },
      {
        method: 'POST',
        path: '/v1/me/people',
        limit: write,
        status: 201,
        handle: ({ ctx, body }) => places.keepPerson(ctx, body),
      },
      {
        method: 'DELETE',
        path: '/v1/me/people/:id',
        limit: write,
        handle: ({ ctx, params }) => places.dropPerson(ctx, params.id),
      },
      {
        method: 'POST',
        path: '/v1/me/places',
        limit: scarce,
        limitBy: 'address',
        status: 201,
        handle: ({ ctx, body }) => places.suggest(ctx, body),
      },
      {
        method: 'POST',
        path: '/v1/me/places/:id/report',
        limit: write,
        handle: ({ ctx, params, body }) => places.report(ctx, params.id, body),
      },
      {
        method: 'GET',
        path: '/v1/me/orders/:id/cases',
        limit: browse,
        handle: ({ ctx, params }) => support.mine(ctx, params.id),
      },
      {
        method: 'POST',
        path: '/v1/me/orders/:id/cases',
        limit: write,
        handle: ({ ctx, params, body }) => support.open(ctx, params.id, body),
      },
      {
        method: 'GET',
        path: '/v1/admin/cases',
        limit: browse,
        handle: ({ ctx, query }) => support.queue(ctx, query),
      },
      {
        method: 'POST',
        path: '/v1/admin/cases/:id',
        limit: write,
        handle: ({ ctx, params, body }) => support.decide(ctx, params.id, body),
      },
      {
        method: 'GET',
        path: '/v1/supplier/performance',
        limit: browse,
        handle: ({ ctx }) => support.performance(ctx),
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
      { method: 'GET', path: '/v1/me/visits', limit: browse, handle: ({ ctx }) => appointments.mine(ctx) },
      {
        method: 'POST',
        path: '/v1/me/visits/:id',
        limit: scarce,
        handle: ({ ctx, params, body }) => appointments.change(ctx, params.id, body, false),
      },
      {
        method: 'GET',
        path: '/v1/supplier/visits',
        limit: browse,
        handle: ({ ctx }) => appointments.desk(ctx),
      },
      {
        method: 'POST',
        path: '/v1/supplier/places/:id/slots',
        limit: write,
        handle: ({ ctx, params, body }) => appointments.publish(ctx, params.id, body),
      },
      {
        method: 'POST',
        path: '/v1/supplier/visits/:id',
        limit: write,
        handle: ({ ctx, params, body }) => appointments.change(ctx, params.id, body, true),
      },
      { method: 'GET', path: '/v1/me/roadside', limit: browse, handle: ({ ctx }) => me.roadside(ctx) },
      {
        method: 'POST',
        path: '/v1/me/roadside',
        limit: scarce,
        limitBy: 'address',
        body: false,
        handle: () => {
          throw new ServiceError('DISPATCH_UNAVAILABLE', 503);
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
        ['/errors', ({ ctx }) => admin.errors(ctx)],
        ['/log', ({ ctx }) => admin.log(ctx)],
        ['/places', ({ ctx }) => admin.places(ctx)],
        ['/places/:id', ({ ctx, params }) => admin.place(ctx, params.id)],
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
        ['POST', '/places', ({ ctx, body }) => admin.savePlace(ctx, null, body)],
        ['PUT', '/places/:id', ({ ctx, params, body }) => admin.savePlace(ctx, params.id, body)],
        ['POST', '/errors/settle', ({ ctx, body }) => admin.settleError(ctx, body)],
        ['POST', '/searches/forget', ({ ctx, body }) => admin.forgetSearch(ctx, body)],
      ].map(([method, path, handle]) => ({ method, path: '/v1/admin' + path, limit: write, handle })),
      ...[
        ['POST', '/suppliers/:id/invite', ({ ctx, params }) => admin.inviteSupplier(ctx, params.id)],
        [
          'DELETE',
          '/suppliers/:id/devices/:device',
          ({ ctx, params }) => admin.removeDevice(ctx, params.id, params.device),
        ],
        ['DELETE', '/places/:id', ({ ctx, params }) => admin.hidePlace(ctx, params.id)],
        ['DELETE', '/access/:id', ({ ctx, params }) => admin.revoke(ctx, params.id)],
      ].map(([method, path, handle]) => ({
        method,
        path: '/v1/admin' + path,
        body: false,
        limit: write,
        handle,
      })),
    ].map(protect),
  });
}
