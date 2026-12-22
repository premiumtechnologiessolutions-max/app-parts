/**
 * Codes by WhatsApp, straight through Meta's Cloud API. A business may only write first with a template Meta has
 * approved; a code goes in an "authentication" one, whose words Meta writes and whose button copies the code.
 * https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/authentication-templates/authentication-templates
 */
const META = 'https://graph.facebook.com/v27.0';
const languages = ['ar', 'en'];

/** `reason` is Meta's own error number: enough to look the problem up, with nothing about the customer in it. */
class WhatsAppError extends Error {
  constructor(reason) {
    super('WhatsApp refused the request');
    this.name = 'WhatsAppError';
    this.reason = reason;
  }
}

async function post(path, token, body, request) {
  const res = await request(`${META}/${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error', // the key goes to Meta and nowhere else
    signal: AbortSignal.timeout(8000),
  });
  const answer = await res.json().catch(() => null);
  if (!res.ok || !answer || answer.error) throw new WhatsAppError(answer?.error?.code ?? res.status);
  return answer;
}

/**
 * Sends one code. Resolves when Meta accepts the message, which is not yet delivery: a number without WhatsApp is
 * accepted too and fails later, so no screen may say that a code arrived.
 */
export const createWhatsAppCodes =
  ({ token, phoneId, template }, request = fetch) =>
  async ({ phone, code, lang }) => {
    const parameters = [{ type: 'text', text: code }];
    const answer = await post(
      `${phoneId}/messages`,
      token,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: phone.slice(1),
        type: 'template',
        template: {
          name: template,
          language: { code: lang },
          components: [
            { type: 'body', parameters },
            { type: 'button', sub_type: 'url', index: '0', parameters }, // Meta's name for the copy button
          ],
        },
      },
      request,
    );
    if (!answer.messages?.[0]?.id) throw new WhatsAppError();
  };

/** Creates the message in both languages, or updates it. Returns what Meta says about each. */
export async function saveCodeTemplate({ token, accountId, template }, request = fetch) {
  const { data } = await post(
    `${accountId}/upsert_message_templates`,
    token,
    {
      name: template,
      languages,
      category: 'AUTHENTICATION',
      components: [
        { type: 'BODY', add_security_recommendation: true },
        { type: 'FOOTER', code_expiration_minutes: 10 }, // as long as ask_phone_code keeps a code
        { type: 'BUTTONS', buttons: [{ type: 'OTP', otp_type: 'COPY_CODE' }] },
      ],
    },
    request,
  );
  return data;
}
