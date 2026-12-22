import test from 'node:test';
import assert from 'node:assert/strict';
import { readConfig } from '../src/config.mjs';
import { createAccountLookup } from '../src/identity-repository.mjs';
const env = {
  DATABASE_URL: 'postgres://localhost/test',
  OIDC_ISSUER: 'https://identity.example',
  OIDC_JWKS_URL: 'https://identity.example/keys',
  OIDC_AUDIENCE: 'app',
};
test('valid configuration preserves exact issuer', () =>
  assert.equal(readConfig(env).issuer, env.OIDC_ISSUER));
test('reject missing credentials and insecure issuer', () => {
  assert.throws(() => readConfig({}));
  assert.throws(() => readConfig({ ...env, OIDC_ISSUER: 'http://identity.example' }));
});
test('reject invalid port and database protocol', () => {
  assert.throws(() => readConfig({ ...env, PORT: '0' }));
  assert.throws(() => readConfig({ ...env, DATABASE_URL: 'https://example.com' }));
});
test('notifications need all three settings, and test servers are refused in production', () => {
  assert.equal(readConfig(env).push, null);
  const vapid = { VAPID_PUBLIC_KEY: 'a', VAPID_PRIVATE_KEY: 'b', VAPID_SUBJECT: 'https://example.com' };
  assert.equal(readConfig({ ...env, ...vapid }).push.vapid.privateKey, 'b');
  for (const k of Object.keys(vapid)) assert.throws(() => readConfig({ ...env, ...vapid, [k]: '' }), k);
  assert.throws(() => readConfig({ ...env, ...vapid, VAPID_SUBJECT: 'someone' }));
  assert.equal(readConfig(env).phoneCodes, null);
  const demo = { ...env, DEMO_DATA: '1', PHONE_CODES: 'test' };
  assert.equal(readConfig(demo).phoneCodes, 'test');
  // Codes shown on the screen prove nothing: never beside real customers.
  for (const bad of [{ NODE_ENV: 'production' }, { DEMO_DATA: '' }, { PHONE_CODES: 'sms' }])
    assert.throws(() => readConfig({ ...demo, ...bad }), /PHONE_CODES/);
  const fake = { ...env, ...vapid, PUSH_TEST_ORIGIN: 'http://127.0.0.1:4010/x' };
  assert.equal(readConfig(fake).push.testOrigin, 'http://127.0.0.1:4010');
  assert.throws(() => readConfig({ ...fake, NODE_ENV: 'production' }));
});
test('identity lookup scopes issuer and subject', async () => {
  const lookup = createAccountLookup(
    {
      query: async (sql, args) => {
        assert.deepEqual(args, ['issuer', 'subject']);
        assert.match(sql, /s.issuer=\$1 AND s.subject=\$2/);
        return { rows: [{ id: 'a', status: 'active' }] };
      },
    },
    'issuer',
  );
  assert.equal((await lookup('subject')).id, 'a');
});
