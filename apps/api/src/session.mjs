import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { ServiceError } from './vehicle-service.mjs';

const COOKIE = 'ap_session';
const DAYS = 180;
const tokenShape = /^[A-Za-z0-9_-]{43}$/;
export const hashToken = token => createHash('sha256').update(token).digest();
export const newToken = () => randomBytes(32).toString('base64url');
// Easy to read out and type: no letter that looks like a digit. 40 bits, good for one use within 15 minutes.
const letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const deviceCode = () => [...randomBytes(8)].map(b => letters[b & 31]).join('');
const readInvite = input => {
  if (typeof input !== 'string' || input.length > 60) return null;
  if (tokenShape.test(input)) return input;
  const code = input.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return /^[0-9A-HJKMNP-TV-Z]{8}$/.test(code) ? code : null;
};

export function readSessionCookie(header) {
  if (typeof header !== 'string' || header.length > 8192) return null;
  for (const pair of header.split(';')) {
    const at = pair.indexOf('=');
    if (pair.slice(0, at).trim() === COOKIE) {
      const v = pair.slice(at + 1).trim();
      return tokenShape.test(v) ? v : null;
    }
  }
  return null;
}

export function createSessions(client, { secure = false } = {}) {
  return {
    // A device session is an account without credentials: enough to own a garage and orders, nothing more.
    async start() {
      const token = newToken();
      await client.query(
        'WITH a AS (INSERT INTO accounts(id) VALUES($1) RETURNING id) INSERT INTO customer_sessions(token_hash,account_id,expires_at) SELECT $2,id,now()+make_interval(days=>$3) FROM a',
        [randomUUID(), hashToken(token), DAYS],
      );
      return {
        'Set-Cookie': `${COOKIE}=${token}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`,
      };
    },
    async resolve(cookieHeader) {
      const token = readSessionCookie(cookieHeader);
      if (!token) return null;
      const r = await client.query(
        "SELECT a.id,a.status FROM customer_sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>now() AND a.status='active'",
        [hashToken(token)],
      );
      return r.rows[0] ? { accountId: r.rows[0].id, status: r.rows[0].status } : null;
    },
    async redeemInvite(ctx, input) {
      const token = readInvite(input);
      if (!token) throw new ServiceError('INVITE_UNAVAILABLE', 404);
      try {
        const r = await client.query('SELECT redeem_supplier_invite($1,$2) AS id', [
          hashToken(token),
          ctx.accountId,
        ]);
        return { organizationId: r.rows[0].id };
      } catch (e) {
        if (e.code === 'P0002') throw new ServiceError('INVITE_UNAVAILABLE', 404);
        if (e.code === '42501') throw new ServiceError('FORBIDDEN', 403);
        throw e;
      }
    },
  };
}

// Cookies ride along on cross-site requests, so writes must also carry a header a foreign form cannot set.
export function requireSameOriginWrite(req) {
  if (['GET', 'HEAD'].includes(req.method)) return;
  if (
    req.headers['x-app-parts'] !== '1' ||
    (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
  )
    throw new ServiceError('CROSS_SITE_REQUEST', 403);
}
