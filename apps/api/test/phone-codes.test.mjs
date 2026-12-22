import test from 'node:test';
import assert from 'node:assert/strict';
import { createPhoneCodes, createTestCodes } from '../src/phone-codes.mjs';
import { createCustomer } from '../src/customer.mjs';
import { createAppRoutes } from '../src/app-routes.mjs';

const id = '00000000-0000-4000-8000-000000000001',
  ctx = { accountId: id },
  phone = '+96170123456';
const failing = code => ({
  query: async () => {
    throw Object.assign(new Error('x'), { code });
  },
});
/** Answers every function with `answer` and keeps what it was asked. */
const recorder = answer => {
  const asked = [];
  return { asked, query: async (sql, args) => (asked.push([sql, args]), { rows: [{ answer }] }) };
};

test('a code goes to the number on the order, and only its digest to the database', async () => {
  const client = recorder(phone);
  let sent;
  const codes = createPhoneCodes(client, { send: async m => void (sent = m) });
  const out = await codes.ask(ctx, id, { lang: 'ar' });
  assert.deepEqual(out, { proof: 'sent', again: 60 }); // a real provider never shows the code
  assert.equal(sent.phone, phone);
  assert.match(sent.code, /^\d{6}$/);
  const [, args] = client.asked[0];
  assert.ok(!JSON.stringify(args).includes(sent.code));
  // The same six digits typed back give the same digest, for this account and no other.
  const typed = recorder('proved');
  await createPhoneCodes(typed).check(ctx, id, { code: sent.code });
  await createPhoneCodes(typed).check({ accountId: 'other' }, id, { code: sent.code });
  assert.deepEqual(typed.asked[0][1][2], args[3]);
  assert.notDeepEqual(typed.asked[1][1][2], args[3]);
});
test('the demo shows the code instead of sending it', async () => {
  const { shown } = await createPhoneCodes(recorder(phone), { send: createTestCodes() }).ask(ctx, id, {
    lang: 'en',
  });
  assert.match(shown, /^\d{6}$/);
});
test('a message that could not be sent is said, forgotten and logged without the number or the code', async () => {
  const client = recorder(phone),
    lines = [];
  let secret;
  const send = async m => {
    secret = m.code;
    throw new TypeError(`cannot reach ${m.phone} with ${m.code}`);
  };
  const codes = createPhoneCodes(client, { send, logger: { error: l => lines.push(l) } });
  await assert.rejects(codes.ask(ctx, id, { lang: 'ar' }), { code: 'CODE_NOT_SENT', status: 502 });
  assert.match(client.asked[1][0], /^DELETE FROM phone_codes/);
  assert.equal(client.asked[1][1][0], client.asked[0][1][0]);
  assert.deepEqual(lines, [{ code: 'PHONE_CODE_NOT_SENT', error: 'TypeError', reason: undefined }]);
  assert.ok(!JSON.stringify(lines).includes(secret));
});
test('nothing is sent when the database says no', async () => {
  for (const [sqlState, code, status] of [
    ['P0002', 'NOT_FOUND', 404],
    ['22023', 'CODE_NEEDS_MOBILE', 409],
    ['AP004', 'CODE_TOO_SOON', 429],
    ['AP005', 'CODE_LIMIT', 429],
    ['AP006', 'ALREADY_PROVED', 409],
  ])
    await assert.rejects(
      createPhoneCodes(failing(sqlState), { send: () => assert.fail('sent') }).ask(ctx, id, { lang: 'ar' }),
      { code, status },
    );
  const untouched = createPhoneCodes({ query: () => assert.fail('queried') });
  for (const input of [{}, { lang: 'fr' }, { lang: 'ar', phone }, null])
    await assert.rejects(untouched.ask(ctx, id, input), { status: 400 });
  await assert.rejects(untouched.ask(ctx, 'x', { lang: 'ar' }), { status: 404 });
});
test('a wrong code, a dead code and something that is not a code are told apart', async () => {
  const check = (answer, code = '123456') => createPhoneCodes(recorder(answer)).check(ctx, id, { code });
  assert.deepEqual(await check('proved', '١٢٣ ٤٥٦'), { proof: 'proved' });
  await assert.rejects(check('wrong'), { code: 'WRONG_CODE', status: 422 });
  await assert.rejects(check('gone'), { code: 'CODE_GONE', status: 409 });
  await assert.rejects(check('proved', '12345'), { code: 'INVALID_CODE', status: 422 });
});
test('a corrected number is normalised and carries the version that was on screen', async () => {
  const client = recorder(3),
    { change } = createPhoneCodes(client);
  assert.deepEqual(await change(ctx, id, { phone: '03 123 456', version: 2 }), { id, phone: '+9613123456' });
  assert.deepEqual(client.asked[0][1], [id, id, 2, '+9613123456']);
  await assert.rejects(change(ctx, id, { phone: '12', version: 2 }), {
    status: 422,
    fields: { newPhone: 'INVALID_PHONE' },
  });
  await assert.rejects(change(ctx, id, { phone: '03 123 456' }), { status: 400 });
  await assert.rejects(createPhoneCodes(failing('40001')).change(ctx, id, { phone, version: 1 }), {
    code: 'ORDER_CONFLICT',
  });
});

const row = more => ({
  rows: [{ id, phone, kind: 'tyre', partNumber: 'A', phoneProved: false, codeAgain: null, ...more }],
});
test('the buyer sees where they stand and the supplier only whether the number is proved', async () => {
  const both = async (more, codes) => {
    const me = createCustomer({ query: async () => row(more) }, { codes });
    const [theirs] = await me.supplierOrders(ctx);
    assert.ok(!('codeAgain' in theirs) && !('proof' in theirs));
    return [(await me.order(ctx, id)).proof, theirs.phoneProved];
  };
  assert.deepEqual(await both({}, true), ['ask', false]);
  assert.deepEqual(await both({ codeAgain: 0 }, true), ['sent', false]);
  assert.deepEqual(await both({ phone: '+9611234567' }, true), ['landline', false]);
  assert.deepEqual(await both({ phoneProved: true }, true), ['proved', true]);
  // Without a provider nobody is told that something is missing.
  assert.deepEqual(await both({}, false), [null, null]);
});
test('without a provider there is no way to ask for a code', async () => {
  const routes = codes =>
    createAppRoutes({ client: recorder(phone), sessions: {}, authenticate: async () => ctx, codes });
  const ask = { method: 'GET', url: `/v1/me/orders/${id}/code`, headers: {} };
  assert.equal(await routes(null)(ask), null);
  assert.equal((await routes(createTestCodes())(ask)).status, 405);
});
