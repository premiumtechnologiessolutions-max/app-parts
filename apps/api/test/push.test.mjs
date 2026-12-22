import test from 'node:test';
import assert from 'node:assert/strict';
import { generateVAPIDKeys } from 'web-push';
import {
  createPushSender,
  createPushSubscriptions,
  createPushWorker,
  isPushEndpoint,
  runPush,
} from '../src/push.mjs';
import { notices, writeNotice } from '../src/push-notices.mjs';
import { createReceiver } from './push-receiver.mjs';

const order = '00000000-0000-4000-8000-00000000000a',
  endpoint = 'https://fcm.googleapis.com/fcm/send/abc';
const row = {
  id: 'd1',
  subscriptionId: 's1',
  endpoint,
  notice: 'placed',
  attempts: 1,
  lang: 'ar',
  orderId: order,
  state: 'processing',
  confirmed: false,
  agreed: false,
  deliveryMinor: null,
  quantity: 2,
  unitMinor: '1250',
  kind: 'brake_pads',
  partNumber: 'P-1',
  supplier: 'S',
  sells: true,
  vehicleId: order,
  car: { make: 'Kia', makeAr: 'كيا', model: 'Rio', modelAr: 'ريو' },
  detail: [
    { topic: 'insurance', label: '', state: 'late' },
    { topic: 'oil', label: '', state: 'soon' },
  ],
};
test('the server posts only to push services, never to an address of its own network', () => {
  for (const ok of [
    endpoint,
    'https://web.push.apple.com/x',
    'https://updates.push.services.mozilla.com/wpush/v2/x',
  ])
    assert.ok(isPushEndpoint(ok), ok);
  for (const bad of [
    'http://fcm.googleapis.com/x',
    'https://fcm.googleapis.com:8443/x',
    'https://user@fcm.googleapis.com/x',
    'https://fcm.googleapis.com.evil.example/x',
    'https://evilpush.apple.com/x',
    'https://127.0.0.1/x',
    'http://169.254.169.254/latest/meta-data',
    'nonsense',
    null,
  ])
    assert.ok(!isPushEndpoint(bad), String(bad));
  assert.ok(isPushEndpoint('http://127.0.0.1:4010/x', 'http://127.0.0.1:4010'));
});
test('a subscription with the wrong shape never reaches the database', async () => {
  const { save } = createPushSubscriptions({ query: () => assert.fail('queried') });
  const good = { endpoint, ...createReceiver(), lang: 'ar' };
  for (const change of [{ endpoint: 'https://example.com' }, { p256dh: 'x' }, { auth: '' }, { lang: 'fr' }])
    await assert.rejects(save({ accountId: 'a' }, { ...good, ...change }), { code: 'INVALID_SUBSCRIPTION' });
});
test('only the device can read a notice, and the push service sees who sent it', async () => {
  const keys = generateVAPIDKeys(),
    device = createReceiver();
  let sent;
  const send = createPushSender({
    vapid: { ...keys, subject: 'https://example.com' },
    post: async (url, o) => {
      sent = { url, ...o };
      return { status: 201, body: null };
    },
  });
  const notice = writeNotice(row);
  assert.equal(await send({ endpoint, p256dh: device.p256dh, auth: device.auth }, notice), 201);
  assert.equal(sent.url, endpoint);
  assert.equal(sent.redirect, 'error');
  assert.ok(!sent.body.includes(Buffer.from(notice.title)));
  assert.deepEqual(device.read(sent.body), notice);
  assert.match(sent.headers.Authorization, new RegExp(keys.publicKey));
  assert.ok(sent.headers.Topic.length <= 32);
  assert.equal(await send({ endpoint: 'https://10.0.0.1/x' }, notice), 410);
});
test('every notice is written in both languages, with the money right and no customer in it', () => {
  for (const lang of ['ar', 'en'])
    for (const notice of notices) {
      const n = writeNotice({
        ...row,
        lang,
        notice,
        fullName: 'PRIVATE',
        phone: 'PRIVATE',
        address: 'PRIVATE',
      });
      assert.ok(n.title && n.body && n.tag, notice);
      assert.doesNotMatch(JSON.stringify(n), /undefined|null|PRIVATE/);
    }
  const say = o => writeNotice({ ...row, lang: 'en', ...o });
  assert.match(say({}).body, /\$25\b/);
  assert.match(say({ notice: 'confirmed', deliveryMinor: '350' }).body, /\$28\.50 with delivery\. Agree/);
  assert.doesNotMatch(say({ notice: 'confirmed', deliveryMinor: '0', agreed: true }).body, /Agree/);
  assert.equal(say({}).url, '/supplier');
  assert.equal(say({ notice: 'shipped' }).url, `/orders/${order}`);
  assert.deepEqual(say({ notice: 'due' }), {
    title: 'Kia Rio: it is time',
    body: 'Due: Insurance. Soon: Oil change',
    lang: 'en',
    tag: order,
    url: `/garage/${order}`,
  });
  assert.equal(
    say({ notice: 'due', detail: [{ topic: 'other', label: 'Horn', state: 'soon' }] }).body,
    'Horn',
  );
});
/** One round against a database that hands out `due`. Returns the statements that followed. */
async function round(due, send) {
  const did = [],
    logged = [];
  const work = createPushWorker({
    client: {
      query: async (sql, args) => {
        if (/take_push/.test(sql)) return { rows: [due] };
        if (!/queue_push/.test(sql)) did.push([sql.split(' ')[0], args[0]]);
        return { rows: [] };
      },
    },
    send,
    logger: { error: e => logged.push(e) },
  });
  assert.equal(await work(), 1);
  return { did, logged };
}
test('delivered notices are settled, failures wait for their retry, dead devices are forgotten', async () => {
  assert.deepEqual((await round(row, async () => 201)).did, [['UPDATE', 'd1']]);
  assert.deepEqual((await round(row, async () => 410)).did, [['DELETE', 's1']]);
  const refused = await round(row, async () => 503);
  assert.deepEqual([refused.did, refused.logged[0].code], [[], 'PUSH_REFUSED']);
  const failed = await round(row, async () => {
    throw new TypeError('fetch failed: ' + endpoint);
  });
  assert.deepEqual(failed.did, []);
  assert.doesNotMatch(JSON.stringify(failed.logged), /googleapis/); // the address is a secret of the device
});
test('nobody is told about something already dealt with', async () => {
  const never = () => assert.fail('sent');
  for (const old of [
    { confirmed: true },
    { state: 'cancelled' },
    { notice: 'confirmed', state: 'shipped' },
    { notice: 'shipped', state: 'delivered' },
  ])
    assert.deepEqual((await round({ ...row, ...old }, never)).did, [['UPDATE', 'd1']]);
});
test('a round that fails does not stop the next one, and stopping waits for the last', async () => {
  let rounds = 0,
    finished = 0;
  const stop = runPush(
    async () => {
      if (++rounds === 1) throw new Error('database away');
      await new Promise(r => setTimeout(r, 5));
      finished++;
      return 0;
    },
    { every: 1, logger: { error() {} } },
  );
  while (rounds < 3) await new Promise(r => setTimeout(r, 1));
  await stop();
  assert.equal(finished, rounds - 1);
  const after = rounds;
  await new Promise(r => setTimeout(r, 15));
  assert.equal(rounds, after);
});
