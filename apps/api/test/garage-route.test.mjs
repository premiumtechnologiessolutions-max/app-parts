import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createGarageRoute } from '../src/garage-route.mjs';
const route = createGarageRoute({
  authenticate: async h => (h === 'Bearer valid' ? { accountId: 'a' } : null),
  garage: { list: async () => [], register: async (ctx, input) => input },
});
function req(body, headers = {}, method = 'POST') {
  return Object.assign(Readable.from([Buffer.from(body)]), {
    url: '/v1/vehicles',
    method,
    headers: { authorization: 'Bearer valid', 'content-type': 'application/json', ...headers },
  });
}
test('register JSON', async () => assert.equal((await route(req('{"variantId":"v"}'))).status, 201));
test('reject malformed JSON', async () => assert.equal((await route(req('{'))).status, 400));
test('reject oversized body', async () => assert.equal((await route(req('x'.repeat(16385)))).status, 413));
test('reject unsupported media', async () =>
  assert.equal((await route(req('{}', { 'content-type': 'text/plain' }))).status, 415));
test('list and authorization', async () => {
  assert.equal((await route(req('', {}, 'GET'))).status, 200);
  assert.equal((await route(req('', { authorization: '' }, 'GET'))).status, 401);
});
