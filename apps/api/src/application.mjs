import { deployment } from '../../../packages/domain/src/market.mjs';
import { countrySite } from './country-site.mjs';
import { createApi } from './server.mjs';
import { createSessions, requireSameOriginWrite } from './session.mjs';
import { createAppRoutes } from './app-routes.mjs';
import { createShop } from './shop.mjs';
import { createCarBook } from './car-book.mjs';
import { createPageHeads } from './page-heads.mjs';

/** The site and its API as one server. Whoever calls is a device with a session cookie, or nobody. */
export function createApplication({
  client,
  logger = console,
  site = null,
  limit,
  secureCookies = false,
  staff = null,
  demo = false,
  push = null,
  codes = null,
  version = null,
  siteUrl = null,
  installation = deployment(),
}) {
  if (typeof client?.query !== 'function') throw new TypeError('Missing database client');
  if (secureCookies && !staff) throw new Error('Secure deployments require a staff authorizer');
  const sessions = createSessions(client, { secure: secureCookies });
  const authenticate = async req => {
    const ctx = await sessions.resolve(req.headers.cookie);
    if (ctx) requireSameOriginWrite(req);
    return ctx;
  };
  const shop = createShop(client),
    book = createCarBook(client),
    heads = createPageHeads({ shop, book });
  // Where this site lives. Without SITE_URL, as on a developer's machine, it is wherever it was asked.
  const originOf = req => {
    if (siteUrl) return siteUrl;
    const host = req.headers.host ?? '';
    return 'http://' + (/^[\w.-]{1,100}(:\d{1,5})?$/.test(host) ? host : 'localhost');
  };
  return createApi({
    logger,
    site: countrySite(
      installation,
      site && ((req, res) => site(req, res, url => heads.describe(url, originOf(req)))),
    ),
    version,
    ready: () => client.query('SELECT 1'),
    route: createAppRoutes({
      client,
      sessions,
      authenticate,
      staff,
      limit,
      demo,
      push,
      codes,
      logger,
      shop,
      book,
      heads,
      originOf,
    }),
  });
}
