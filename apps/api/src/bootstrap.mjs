import { readConfig } from './config.mjs';
import { createApplication } from './application.mjs';
import { createAccountLookup } from './identity-repository.mjs';
import { createRateLimiter } from './rate-limit.mjs';
import { loadSite } from './static-site.mjs';
import { createTestCodes } from './phone-codes.mjs';
import { createWhatsAppCodes } from './whatsapp.mjs';
import { createPushSender, createPushWorker, runPush } from './push.mjs';
import { CARS, createDueReminders } from './due-reminders.mjs';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { createRemoteJWKSet, jwtVerify, errors } from 'jose';
const config = readConfig(process.env);
const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 10,
  connectionTimeoutMillis: 5000,
  statement_timeout: 5000,
});
// An idle connection dropping must not take the process down.
pool.on('error', e => console.error({ code: 'DATABASE_IDLE_ERROR', sqlState: e.code }));
const jwks = config.jwksUrl ? createRemoteJWKSet(new URL(config.jwksUrl), { timeoutDuration: 5000 }) : null;
const verifyToken = async token => {
  if (!jwks) return null;
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: config.issuer,
      audience: config.audience,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'sub', 'iss', 'aud'],
    });
    return payload;
  } catch (e) {
    if (
      e instanceof errors.JWTExpired ||
      e instanceof errors.JWTClaimValidationFailed ||
      e instanceof errors.JWSSignatureVerificationFailed ||
      e instanceof errors.JWSInvalid ||
      e instanceof errors.JWTInvalid ||
      e instanceof errors.JOSEAlgNotAllowed ||
      e instanceof errors.JWKSNoMatchingKey
    )
      return null;
    throw e;
  }
};
const codes = { test: createTestCodes, whatsapp: () => createWhatsAppCodes(config.whatsapp) };
const site = await loadSite(fileURLToPath(new URL('../../web/public', import.meta.url)));
const server = createApplication({
  client: pool,
  verifyToken,
  findAccount: createAccountLookup(pool, config.issuer),
  site,
  limit: createRateLimiter({ trustProxy: config.trustProxy }),
  secureCookies: config.production,
  demo: config.demo,
  push: config.push,
  codes: codes[config.phoneCodes]?.() ?? null,
});
server.requestTimeout = 10000;
server.headersTimeout = 5000;
try {
  await pool.query('SELECT 1');
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, config.host, resolve);
  });
} catch (e) {
  await pool.end();
  throw e;
}
console.log(`961 Auto Parts is listening on http://${config.host}:${config.port}`);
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
