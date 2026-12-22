const need = (env, k) => {
  const v = env[k];
  if (typeof v !== 'string' || !v.trim()) throw new Error('Missing ' + k);
  return v;
};
/** The key to the owner's WhatsApp Business account, one of its ids (`k`, returned as `as`) and the message's name. */
export function readWhatsApp(env, k, as) {
  const token = need(env, 'WHATSAPP_TOKEN').trim(),
    id = need(env, k).trim(),
    template = env.WHATSAPP_TEMPLATE || 'app_parts_code';
  // Meta's ids are digits. A phone number here is the likely mistake, and only its + gives it away.
  if (!/^\d{5,20}$/.test(id)) throw new Error(`Invalid ${k}: it is the id Meta shows, not the phone number`);
  if (!/^[a-z0-9_]{1,512}$/.test(template)) throw new Error('Invalid WHATSAPP_TEMPLATE');
  return { token, [as]: id, template };
}
export function readConfig(env) {
  const required = k => need(env, k);
  const https = k => {
    const u = new URL(required(k));
    if (u.protocol !== 'https:' || u.username || u.password || u.hash) throw new Error('Invalid ' + k);
    return u.href;
  };
  const databaseUrl = required('DATABASE_URL');
  if (!['postgres:', 'postgresql:'].includes(new URL(databaseUrl).protocol))
    throw new Error('Invalid DATABASE_URL');
  // Device sessions work on their own. OIDC is optional, but never half-configured.
  const usesOidc = ['OIDC_ISSUER', 'OIDC_JWKS_URL', 'OIDC_AUDIENCE'].some(k => env[k] !== undefined);
  let oidc = {};
  if (usesOidc) {
    const issuer = required('OIDC_ISSUER');
    https('OIDC_ISSUER');
    oidc = { issuer, jwksUrl: https('OIDC_JWKS_URL'), audience: required('OIDC_AUDIENCE') };
  }
  // Browser notifications are optional too. The private key signs every one of them.
  let push = null;
  if (['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'].some(k => env[k])) {
    const subject = required('VAPID_SUBJECT');
    if (!/^(https:\/\/|mailto:)\S+$/.test(subject)) throw new Error('Invalid VAPID_SUBJECT');
    push = {
      vapid: {
        subject,
        publicKey: required('VAPID_PUBLIC_KEY'),
        privateKey: required('VAPID_PRIVATE_KEY'),
      },
    };
    if (env.PUSH_TEST_ORIGIN) {
      if (env.NODE_ENV === 'production') throw new Error('PUSH_TEST_ORIGIN is for tests only');
      push.testOrigin = new URL(env.PUSH_TEST_ORIGIN).origin;
    }
  }
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  const production = env.NODE_ENV === 'production',
    demo = env.DEMO_DATA === '1';
  // Codes that prove a phone number: sent by WhatsApp, or by a stand-in that shows the code on the screen. The
  // stand-in proves nothing, so it never runs beside real customers.
  const phoneCodes = env.PHONE_CODES || null;
  if (![null, 'test', 'whatsapp'].includes(phoneCodes)) throw new Error('Invalid PHONE_CODES');
  if (phoneCodes === 'test' && (production || !demo))
    throw new Error('PHONE_CODES=test is for the demo only');
  return {
    databaseUrl,
    ...oidc,
    push,
    phoneCodes,
    whatsapp: phoneCodes === 'whatsapp' ? readWhatsApp(env, 'WHATSAPP_PHONE_ID', 'phoneId') : null,
    port,
    host: env.HOST ?? '127.0.0.1',
    production,
    demo,
    trustProxy: env.TRUST_PROXY === '1',
  };
}
