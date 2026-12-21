import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthenticator } from '../src/auth.mjs';
import { createVehicleRoute } from '../src/vehicle-route.mjs';
import { createVehicleService } from '../src/vehicle-service.mjs';
const id = '00000000-0000-0000-0000-000000000001';
const authenticate = createAuthenticator({
  verifyToken: async t => (t === 'valid' ? { sub: 'subject' } : null),
  findAccount: async () => ({ id: 'a', status: 'active' }),
});
const vehicles = createVehicleService({
  findOwned: async () => ({ id, ownerId: 'a', variantId: 'v', nickname: null }),
});
const route = createVehicleRoute({ authenticate, vehicles });
const req = (authorization, method = 'GET') => ({
  url: '/v1/vehicles/' + id,
  method,
  headers: { authorization },
});
test('valid authenticated vehicle request', async () =>
  assert.equal((await route(req('Bearer valid'))).status, 200));
test('missing or invalid credentials', async () => {
  for (const h of [undefined, 'Bearer invalid', 'Basic valid'])
    assert.equal((await route(req(h))).status, 401);
});
test('unsupported method', async () =>
  assert.equal((await route(req('Bearer valid', 'DELETE'))).status, 405));
test('suspended account denied', async () =>
  assert.equal(
    await createAuthenticator({
      verifyToken: async () => ({ sub: 's' }),
      findAccount: async () => ({ id: 'a', status: 'suspended' }),
    })('Bearer valid'),
    null,
  ));
test('unexpected verifier failure propagates', async () =>
  assert.rejects(
    createAuthenticator({
      verifyToken: async () => {
        throw Error('unavailable');
      },
      findAccount: async () => null,
    })('Bearer valid'),
  ));
