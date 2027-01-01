import { deployment } from '../../../packages/domain/src/market.mjs';
/** @typedef {Record<string,string|undefined>} Environment
 * @param {Environment} env @param {string} k */
const need = (env, k) => {
  const v = env[k];
  if (typeof v !== 'string' || !v.trim()) throw new Error('Missing ' + k);
  return v;
};
/** The key to the owner's WhatsApp Business account, one of its ids (`k`, returned as `as`) and the message's name.
 * @template {'accountId'|'phoneId'} K @param {Environment} env @param {string} k @param {K} as */
export function readWhatsApp(env, k, as) {
  const token = need(env, 'WHATSAPP_TOKEN').trim(),
    id = need(env, k).trim(),
    template = env.WHATSAPP_TEMPLATE || 'app_parts_code';
  // Meta's ids are digits. A phone number here is the likely mistake, and only its + gives it away.
  if (!/^\d{5,20}$/.test(id)) throw new Error(`Invalid ${k}: it is the id Meta shows, not the phone number`);
  if (!/^[a-z0-9_]{1,512}$/.test(template)) throw new Error('Invalid WHATSAPP_TEMPLATE');
  return /** @type {{token:string, template:string} & Record<K,string>} */ ({ token, [as]: id, template });
}
/** @param {Environment} env */
export function readConfig(env) {
  /** @param {string} k */
  const required = k => need(env, k);
  const databaseUrl = required('DATABASE_URL');
  if (!['postgres:', 'postgresql:'].includes(new URL(databaseUrl).protocol))
    throw new Error('Invalid DATABASE_URL');
  // Browser notifications are optional. The private key signs every one of them.
  /** @type {{vapid:{subject:string,publicKey:string,privateKey:string},testOrigin?:string}|null} */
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
  if (production && demo) throw new Error('DEMO_DATA is incompatible with production');
  const installation = deployment(env.MARKET_CODE, env.MARKET_MODE);
  if (installation.preview && (demo || push || phoneCodes))
    throw new Error('Previews cannot send messages or run demo data');
  return {
    installation,
    databaseUrl,
    push,
    phoneCodes,
    whatsapp: phoneCodes === 'whatsapp' ? readWhatsApp(env, 'WHATSAPP_PHONE_ID', 'phoneId') : null,
    port,
    host: env.HOST ?? '127.0.0.1',
    production,
    demo,
    trustProxy: env.TRUST_PROXY === '1',
    // The site's own address, for links that travel: https://961autoparts.com
    siteUrl: env.SITE_URL ? new URL(env.SITE_URL).origin : null,
    commit: /^[0-9a-f]{7,40}$/.test(env.COMMIT ?? '') ? env.COMMIT : null, // set when the image is built
  };
}
