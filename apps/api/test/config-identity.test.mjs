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
