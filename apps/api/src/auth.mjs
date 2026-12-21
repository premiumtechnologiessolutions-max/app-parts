// Verifier must validate signature, issuer, audience and expiration.
export function createAuthenticator({ verifyToken, findAccount }) {
  return async function authenticate(header) {
    if (typeof header !== 'string' || header.length > 8192) return null;
    const match = /^Bearer ([A-Za-z0-9._~-]+)$/i.exec(header);
    if (!match) return null;
    const claims = await verifyToken(match[1]);
    if (!claims || typeof claims.sub !== 'string' || !claims.sub) return null;
    const account = await findAccount(claims.sub);
    if (!account || account.status !== 'active' || typeof account.id !== 'string' || !account.id) return null;
    return { accountId: account.id, status: account.status };
  };
}
