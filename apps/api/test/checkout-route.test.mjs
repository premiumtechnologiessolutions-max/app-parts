import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createCheckoutRoute } from '../src/checkout-route.mjs';
import { ServiceError } from '../src/vehicle-service.mjs';
const route = createCheckoutRoute({
  authenticate: async h => (h === 'Bearer valid' ? { accountId: 'buyer' } : null),
  checkout: async (ctx, input) => {
    assert.equal(ctx.accountId, 'buyer');
    if (input.version === 1) throw new ServiceError('CHECKOUT_CONFLICT', 409);
    return { id: 'order' };
  },
});
function req(version = 0, auth = 'Bearer valid', method = 'POST') {
  return Object.assign(Readable.from([Buffer.from(JSON.stringify({ version }))]), {
    url: '/v1/checkout',
    method,
    headers: { authorization: auth, 'content-type': 'application/json' },
  });
}
test('checkout returns order reference', async () =>
  assert.equal((await route(req())).body.data.id, 'order'));
test('checkout requires authentication', async () => assert.equal((await route(req(0, ''))).status, 401));
test('checkout conflict returned', async () => assert.equal((await route(req(1))).status, 409));
test('checkout method constrained', async () =>
  assert.equal((await route(req(0, 'Bearer valid', 'GET'))).status, 405));
