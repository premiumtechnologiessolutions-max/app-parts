import { createApi } from './server.mjs';
import { createSessions, requireSameOriginWrite } from './session.mjs';
import { createAppRoutes } from './app-routes.mjs';

/** The site and its API as one server. Whoever calls is a device with a session cookie, or nobody. */
export function createApplication({
  client,
  logger,
  site = null,
  limit,
  secureCookies = false,
  demo = false,
  push = null,
  codes = null,
  version = null,
}) {
  if (typeof client?.query !== 'function') throw new TypeError('Missing database client');
  const sessions = createSessions(client, { secure: secureCookies });
  const authenticate = async req => {
    const ctx = await sessions.resolve(req.headers.cookie);
    if (ctx) requireSameOriginWrite(req);
    return ctx;
  };
  return createApi({
    logger,
    site,
    version,
    ready: () => client.query('SELECT 1'),
    route: createAppRoutes({ client, sessions, authenticate, limit, demo, push, codes, logger }),
  });
}
