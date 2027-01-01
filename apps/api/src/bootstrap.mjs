import { createStaffAccess } from './staff-access.mjs';
import { readConfig } from './config.mjs';
import { createApplication } from './application.mjs';
import { createRateLimiter } from './rate-limit.mjs';
import { loadSite } from './static-site.mjs';
import { createTestCodes } from './phone-codes.mjs';
import { createWhatsAppCodes } from './whatsapp.mjs';
import { createPushSender, createPushWorker, runPush } from './push.mjs';
import { CARS, createDueReminders } from './due-reminders.mjs';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { verifyInstallation } from './installation.mjs';
const config = readConfig(process.env);
const pool = new Pool({
  connectionString: config.databaseUrl,
  onConnect: client => verifyInstallation(client, config.installation.pack.code, config),
  max: 10,
  connectionTimeoutMillis: 5000,
  statement_timeout: 5000,
});
// An idle connection dropping must not take the process down.
pool.on('error', e =>
  console.error({ code: 'DATABASE_IDLE_ERROR', sqlState: 'code' in e ? e.code : undefined }),
);
const codes = { test: createTestCodes, whatsapp: () => createWhatsAppCodes(config.whatsapp) };
const site = await loadSite(fileURLToPath(new URL('../../web/public', import.meta.url)));
const server = createApplication({
  client: pool,
  installation: config.installation,
  site,
  limit: createRateLimiter({ trustProxy: config.trustProxy }),
  secureCookies: config.production,
  staff: config.production ? createStaffAccess(pool, process.env.STAFF_AUTH_KEY) : null,
  demo: config.demo,
  push: config.push,
  codes: codes[config.phoneCodes]?.() ?? null,
  siteUrl: config.siteUrl,
  version: { release: site.release, commit: config.commit, since: new Date().toISOString() },
});
server.requestTimeout = 10000;
server.headersTimeout = 5000;
try {
  await pool.query('SELECT 1');
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, config.host, () => {
      server.off('error', reject);
      resolve(undefined);
    });
  });
} catch (e) {
  await pool.end();
  throw e;
}
console.log(`${config.installation.pack.brand} is listening on http://${config.host}:${config.port}`);
const stopPush = config.push
  ? runPush(createPushWorker({ client: pool, send: createPushSender(config.push) }))
  : async () => {};
const stopReminders = config.push
  ? runPush(createDueReminders({ client: pool }), { every: 300000, full: CARS })
  : async () => {};
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    if (stopping) return;
    stopping = true;
    server.close(async () => {
      await Promise.all([stopPush(), stopReminders()]);
      await pool.end();
    });
  });
