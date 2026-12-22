import { createApi } from './server.mjs';
import { createAuthenticator } from './auth.mjs';
import { createVehicleRoute } from './vehicle-route.mjs';
import { createVehicleService } from './vehicle-service.mjs';
import { createVehicleRepository } from './vehicle-repository.mjs';
import { createGarageRoute } from './garage-route.mjs';
import { createGarageService } from './garage-service.mjs';
import { createGarageRepository } from './garage-repository.mjs';
import { createMaintenanceService } from './maintenance.mjs';
import { createMaintenanceRoute } from './maintenance-route.mjs';
import { createCatalogRoute } from './catalog-route.mjs';
import { createPartsRoute } from './parts-route.mjs';
import { createOffersRoute } from './offers-route.mjs';
import { createSupplierRoute } from './supplier-route.mjs';
import { createSupplierService } from './supplier-service.mjs';
import { createOfferRevisionRoute } from './offer-revision-route.mjs';
import { createOfferRevision } from './offer-revision.mjs';
import { createOrderRoute } from './order-route.mjs';
import { createOrderRead } from './order-read.mjs';
import { createOrderCancel } from './order-cancel.mjs';
import { createCheckoutRoute } from './checkout-route.mjs';
import { createCheckoutService } from './checkout-service.mjs';
import { createSessions, requireSameOriginWrite } from './session.mjs';
import { createAppRoutes } from './app-routes.mjs';
export function createApplication({
  client,
  verifyToken,
  findAccount,
  logger,
  site = null,
  limit,
  secureCookies = false,
  demo = false,
  push = null,
  codes = null,
}) {
  if (
    typeof client?.query !== 'function' ||
    typeof verifyToken !== 'function' ||
    typeof findAccount !== 'function'
  )
    throw new TypeError('Missing application dependencies');
  const authenticate = createAuthenticator({ verifyToken, findAccount });
  const sessions = createSessions(client, { secure: secureCookies });
  // A bearer token always wins; the device cookie is only consulted without one.
  const authenticateRequest = async req => {
    if (req.headers.authorization) return authenticate(req.headers.authorization);
    const ctx = await sessions.resolve(req.headers.cookie);
    if (ctx) requireSameOriginWrite(req);
    return ctx;
  };
  const appRoutes = createAppRoutes({
    client,
    sessions,
    authenticate: authenticateRequest,
    limit,
    demo,
    push,
    codes,
    logger,
  });
  const vehicles = createVehicleService(createVehicleRepository(client));
  const vehicleRoute = createVehicleRoute({ authenticate, vehicles });
  const garageRoute = createGarageRoute({
    authenticate: (_, req) => authenticateRequest(req),
    garage: createGarageService(createGarageRepository(client)),
  });
  const maintenanceRoute = createMaintenanceRoute({
    authenticate: (_, req) => authenticateRequest(req),
    maintenance: createMaintenanceService(client),
  });
  const catalogRoute = createCatalogRoute({ client });
  const partsRoute = createPartsRoute({ client });
  const offersRoute = createOffersRoute({ client });
  const supplierRoute = createSupplierRoute({ authenticate, supplier: createSupplierService(client) });
  const revisionRoute = createOfferRevisionRoute({ authenticate, revise: createOfferRevision(client) });
  const orderRoute = createOrderRoute({
    authenticate,
    read: createOrderRead(client),
    cancel: createOrderCancel(client),
  });
  const checkoutRoute = createCheckoutRoute({ authenticate, checkout: createCheckoutService(client) });
  return createApi({
    logger,
    site,
    ready: () => client.query('SELECT 1'),
    route: async req =>
      (await appRoutes(req)) ??
      (await checkoutRoute(req)) ??
      (await orderRoute(req)) ??
      (await revisionRoute(req)) ??
      (await supplierRoute(req)) ??
      (await offersRoute(req)) ??
      (await partsRoute(req)) ??
      (await catalogRoute(req)) ??
      (await maintenanceRoute(req)) ??
      (await garageRoute(req)) ??
      (await vehicleRoute(req)),
  });
}
