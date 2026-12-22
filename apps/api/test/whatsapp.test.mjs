import test from 'node:test';
import assert from 'node:assert/strict';
import { createWhatsAppCodes, saveCodeTemplate } from '../src/whatsapp.mjs';
import { createPhoneCodes } from '../src/phone-codes.mjs';

const account = { token: 'secret-key', phoneId: '106540352242922', template: 'app_parts_code' },
  message = { phone: '+96170123456', code: '012345', lang: 'ar' };
/** Stands in for Meta: keeps what it was sent and gives `answer`. */
const meta = (answer, status = 200) => {
  const got = [];
  const request = async (url, options) => {
    got.push({ url, ...options, body: JSON.parse(options.body) });
    return new Response(typeof answer === 'string' ? answer : JSON.stringify(answer), { status });
  };
  return { got, request };
};

test('a code goes out in the approved message, in the language of the screen', async () => {
  const { got, request } = meta({ messages: [{ id: 'wamid.1', message_status: 'accepted' }] });
  // Nothing comes back: the screen must never receive a code that was really sent.
  assert.equal(await createWhatsAppCodes(account, request)(message), undefined);
  const [{ url, method, headers, body, redirect, signal }] = got;
  assert.equal(url, 'https://graph.facebook.com/v27.0/106540352242922/messages');
  assert.equal(method, 'POST');
  assert.equal(headers.authorization, 'Bearer secret-key');
  assert.equal(redirect, 'error');
  assert.ok(signal instanceof AbortSignal);
  assert.equal(body.to, '96170123456');
  assert.deepEqual(body.template.language, { code: 'ar' });
  // Meta wants the code twice: once to read and once for the button that copies it.
  assert.deepEqual(body.template.components, [
    { type: 'body', parameters: [{ type: 'text', text: '012345' }] },
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: '012345' }] },
  ]);
});
test('anything but an accepted message is a failure, known by a number', async () => {
  for (const [answer, status, reason] of [
    [{ error: { code: 190, message: 'secret-key expired' } }, 401, 190],
    [{ error: { code: 132001 } }, 404, 132001],
    ['<html>bad gateway</html>', 502, 502],
    [{ messages: [] }, 200, undefined],
  ])
    await assert.rejects(createWhatsAppCodes(account, meta(answer, status).request)(message), e => {
      assert.equal(e.reason, reason);
      assert.doesNotMatch(e.message, /secret-key|70123456|012345/);
      return true;
    });
});
test("Meta's error number reaches the log, and the customer hears that nothing was sent", async () => {
  const lines = [];
  const codes = createPhoneCodes(
    { query: async () => ({ rows: [{ answer: message.phone }] }) },
    {
      send: createWhatsAppCodes(account, meta({ error: { code: 131042 } }, 400).request),
      logger: { error: l => lines.push(l) },
    },
  );
  const id = '00000000-0000-4000-8000-000000000001';
  await assert.rejects(codes.ask({ accountId: id }, id, { lang: 'ar' }), { code: 'CODE_NOT_SENT' });
  assert.deepEqual(lines, [{ code: 'PHONE_CODE_NOT_SENT', error: 'WhatsAppError', reason: 131042 }]);
});
test('the message is created in both languages and lasts as long as a code', async () => {
  const data = [
    { id: '1', status: 'APPROVED', language: 'ar' },
    { id: '2', status: 'PENDING', language: 'en' },
  ];
  const { got, request } = meta({ data });
  const saved = await saveCodeTemplate(
    { token: 'k', accountId: '55555', template: 'app_parts_code' },
    request,
  );
  assert.deepEqual(saved, data);
  assert.equal(got[0].url, 'https://graph.facebook.com/v27.0/55555/upsert_message_templates');
  assert.deepEqual(got[0].body.languages, ['ar', 'en']);
  assert.equal(got[0].body.category, 'AUTHENTICATION');
  assert.equal(got[0].body.components[1].code_expiration_minutes, 10);
});
