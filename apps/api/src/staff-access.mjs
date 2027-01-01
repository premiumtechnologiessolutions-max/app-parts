import { hkdfSync, createHmac } from 'node:crypto';
import { TOTP, Secret } from 'otpauth';
import { ServiceError } from './service-error.mjs';
import { readSessionCookie } from './session.mjs';

// One independent 160-bit authenticator secret per enrollment. Neither the
// database nor a restored dump contains the operator's root key.
export function staffFactor(key, enrollment) {
  if (!/^[0-9a-f]{48,128}$/.test(key) || key.length % 2) throw new Error('Missing staff provisioning key');
  const bytes = hkdfSync('sha256', Buffer.from(key, 'hex'), Buffer.from(enrollment), '961 staff TOTP v1', 20);
  return new TOTP({ secret: new Secret({ buffer: bytes }), digits: 6, period: 30, algorithm: 'SHA1' });
}
const deny = () => {
  throw new ServiceError('NOT_FOUND', 404);
};
const invalid = () => {
  throw new ServiceError('INVALID_STAFF_CODE', 422);
};
const grants = {
  catalogue: ['parts', 'searches'],
  network: ['suppliers', 'places'],
  orders: ['orders', 'cases'],
};

export function createStaffAccess(client, key) {
  const configured = typeof key === 'string' && /^[0-9a-f]{48,128}$/.test(key) && key.length % 2 === 0;
  async function read({ ctx, req }) {
    const token = readSessionCookie(req.headers.cookie);
    if (!token) return deny();
    // A deployment-specific MAC binds the active browser to this installation.
    const binding = configured
      ? createHmac('sha256', Buffer.from(key, 'hex')).update('961 staff session v1|').update(token).digest()
      : null;
    const {
      rows: [row],
    } = await client.query(
      `
    SELECT f.scope,f.enrollment,f.session_hash=$2 AND f.valid_until>now() AS unlocked
    FROM admins a LEFT JOIN staff_factors f ON f.account_id=a.account_id AND f.granted_at=a.granted_at
    WHERE a.account_id=$1 AND a.revoked_at IS NULL AND a.expires_at>now()`,
      [ctx.accountId, binding],
    );
    if (!row) return deny();
    if (!row.enrollment || !configured) return { status: 'enroll', scope: null };
    return { status: row.unlocked ? 'open' : 'code', scope: row.scope, enrollment: row.enrollment, binding };
  }
  const session = async args => {
    const { status, scope } = await read(args);
    return { status, scope };
  };
  return {
    session,
    async authorize(args, area) {
      const { status, scope } = await session(args);
      if (status !== 'open') throw new ServiceError('STAFF_CODE_REQUIRED', 403);
      if (scope !== 'full' && !grants[scope]?.includes(area)) return deny();
    },
    async verify(args) {
      const { enrollment, binding, scope } = await read(args);
      if (!enrollment) return deny();
      const code = args.body?.code;
      if (typeof code !== 'string' || !/^\d{6}$/.test(code) || Object.keys(args.body).length !== 1)
        return invalid();
      // Spend the attempt before checking it. Parallel or distributed submissions
      // cannot pass the durable five-per-five-minute budget for the same grant.
      const attempt = await client.query(
        `
    UPDATE staff_factors SET
      attempts=CASE WHEN attempt_start<=now()-interval '5 minutes' THEN 1 ELSE attempts+1 END,
      attempt_start=CASE WHEN attempt_start<=now()-interval '5 minutes' THEN now() ELSE attempt_start END
    WHERE enrollment=$1 AND (attempts<5 OR attempt_start<=now()-interval '5 minutes')
    RETURNING enrollment`,
        [enrollment],
      );
      if (!attempt.rowCount) throw new ServiceError('SLOW_DOWN', 429);
      const timestamp = Date.now();
      const delta = staffFactor(key, enrollment).validate({ token: code, timestamp, window: 1 });
      if (delta === null) return invalid();
      const step = Math.floor(timestamp / 30000) + delta;
      const saved = await client.query(
        `
    WITH checked AS (
      UPDATE staff_factors f SET last_step=$2,attempts=0,attempt_start=now(),session_hash=$3,
        valid_until=least(a.expires_at,now()+interval '30 minutes')
      FROM admins a WHERE f.enrollment=$1 AND f.last_step<$2 AND a.account_id=f.account_id
        AND a.granted_at=f.granted_at AND a.revoked_at IS NULL AND a.expires_at>now()
      RETURNING a.account_id,a.name
    ) INSERT INTO admin_actions(actor_id,actor_name,action,subject_id)
     SELECT account_id,name,'staff_verified',account_id FROM checked`,
        [enrollment, step, binding],
      );
      if (!saved.rowCount) return invalid();
      return { status: 'open', scope };
    },
  };
}
