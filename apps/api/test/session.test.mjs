import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSessions,
  readSessionCookie,
  requireSameOriginWrite,
  newToken,
  hashToken,
} from '../src/session.mjs';
import { createRateLimiter } from '../src/rate-limit.mjs';
test('only the digest of a session token reaches the database', async () => {
  let args;
  const headers = await createSessions(
    {
      query: async (_, a) => {
        args = a;
        return { rows: [] };
      },
    },
    { secure: true },
  ).start();
  const token = /ap_session=([^;]+)/.exec(headers['Set-Cookie'])[1];
  assert.ok(args[1].equals(hashToken(token)));
  assert.ok(!args.includes(token));
  for (const flag of ['HttpOnly', 'SameSite=Lax', 'Secure', 'Path=/'])
    assert.ok(headers['Set-Cookie'].includes(flag), flag);
});
test('cookie parsing rejects junk without touching the database', async () => {
  const token = newToken();
  assert.equal(readSessionCookie(`a=1; ap_session=${token}`), token);
  for (const c of [undefined, '', 'ap_session=short', `xap_session=${token}`])
    assert.equal(readSessionCookie(c), null);
  assert.equal(
    await createSessions({ query: () => assert.fail('queried') }).resolve('ap_session=nope'),
    null,
  );
});
test('cookie writes need the app header and a same-origin fetch', () => {
  requireSameOriginWrite({ method: 'GET', headers: {} });
  requireSameOriginWrite({
    method: 'POST',
    headers: { 'x-app-parts': '1', 'sec-fetch-site': 'same-origin' },
  });
  for (const headers of [{}, { 'x-app-parts': '1', 'sec-fetch-site': 'cross-site' }])
    assert.throws(() => requireSameOriginWrite({ method: 'POST', headers }), { status: 403 });
});
test('rate limiter refills over time and ignores forged forwarding hops', () => {
  let t = 0;
  const limit = createRateLimiter({ trustProxy: true, now: () => t }),
    rule = { name: 'x', perMinute: 2 };
  const from = ip => ({ headers: { 'x-forwarded-for': `${Math.random()}, ${ip}` } });
  assert.deepEqual(
    [1, 2, 3].map(() => limit(from('9.9.9.9'), rule)),
    [true, true, false],
  );
  assert.equal(limit(from('8.8.8.8'), rule), true);
  t = 30000;
  assert.equal(limit(from('9.9.9.9'), rule), true);
  // Two people behind one address do not share a count when they are known.
  assert.deepEqual(
    ['a', 'a', 'a', 'b'].map(who => limit(from('7.7.7.7'), rule, who)),
    [true, true, false, true],
  );
});
