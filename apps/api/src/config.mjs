export function readConfig(env) {
  const required = k => {
    const v = env[k];
    if (typeof v !== 'string' || !v.trim()) throw new Error('Missing ' + k);
    return v;
  };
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
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  const production = env.NODE_ENV === 'production',
    demo = env.DEMO_DATA === '1';
  return {
    databaseUrl,
    ...oidc,
    port,
    host: env.HOST ?? '127.0.0.1',
    production,
    demo,
    trustProxy: env.TRUST_PROXY === '1',
  };
}
