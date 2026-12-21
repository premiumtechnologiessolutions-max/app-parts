import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createOfferRevisionRoute } from '../src/offer-revision-route.mjs';
import { ServiceError } from '../src/vehicle-service.mjs';
const route = createOfferRevisionRoute({
  authenticate: async h => (h === 'Bearer valid' ? { accountId: 'actor' } : null),
  revise: async (ctx, org, offer, input) => {
    assert.equal(ctx.accountId, 'actor');
    assert.equal(org, 'org');
    assert.equal(offer, 'offer');
    if (input.version !== 0) throw new ServiceError('REVISION_CONFLICT', 409);
    return { version: 1 };
  },
});
function req(version, auth = 'Bearer valid', method = 'PATCH') {
  return Object.assign(Readable.from([Buffer.from(JSON.stringify({ version }))]), {
    url: '/v1/organizations/org/offers/offer/revision',
    method,
    headers: { authorization: auth, 'content-type': 'application/json' },
  });
}
test('authenticated revision', async () => assert.equal((await route(req(0))).body.data.version, 1));
test('stale version conflict', async () => assert.equal((await route(req(1))).status, 409));
test('authentication required', async () => assert.equal((await route(req(0, ''))).status, 401));
test('method constrained', async () =>
  assert.equal((await route(req(0, 'Bearer valid', 'GET'))).status, 405));
