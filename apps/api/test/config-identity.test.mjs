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
  // Real codes need the key and the id of the number that sends them, and are allowed in production.
  const real = {
    ...env,
    PHONE_CODES: 'whatsapp',
    WHATSAPP_TOKEN: 'key',
    WHATSAPP_PHONE_ID: '106540352242922',
  };
  assert.deepEqual(readConfig({ ...real, NODE_ENV: 'production' }).whatsapp, {
    token: 'key',
    phoneId: '106540352242922',
    template: 'app_parts_code',
  });
  assert.equal(readConfig(demo).whatsapp, null);
  for (const [k, bad] of [
    ['WHATSAPP_TOKEN', ''],
    ['WHATSAPP_PHONE_ID', ''],
    ['WHATSAPP_PHONE_ID', '+96170123456'],
    ['WHATSAPP_PHONE_ID', '1065403522/../me'],
    ['WHATSAPP_TEMPLATE', 'App Parts'],
  ])
    assert.throws(() => readConfig({ ...real, [k]: bad }), new RegExp(k));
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
