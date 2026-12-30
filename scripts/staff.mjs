import pg from 'pg';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { staffFactor } from '../apps/api/src/staff-access.mjs';

// Database owner only. A fresh enrollment also replaces a lost authenticator.
export async function enrollStaff(db, key, id, scope) {
  if (!['full', 'orders', 'network', 'catalogue'].includes(scope))
    throw Error('Choose an explicit staff scope');
  const enrollment = randomUUID();
  const factor = staffFactor(key, enrollment);
  const result = await db.query(
    `
   WITH assigned AS (
     INSERT INTO staff_factors(account_id,granted_at,enrollment,scope)
     SELECT account_id,granted_at,$2,$3 FROM admins WHERE account_id=$1 AND expires_at>now() AND revoked_at IS NULL FOR SHARE
     ON CONFLICT(account_id) DO UPDATE SET granted_at=excluded.granted_at, enrollment=excluded.enrollment,scope=excluded.scope,
       session_hash=NULL,valid_until=NULL,last_step=-1,attempts=0,attempt_start=now()
     RETURNING account_id,scope
   ) INSERT INTO admin_actions(actor_id,actor_name,action,subject_id,detail)
     SELECT account_id,'Deployment operator','staff_enrolled',account_id,jsonb_build_object('scope',scope) FROM assigned`,
    [id, enrollment, scope],
  );
  if (!result.rowCount) throw Error('An active grant is required');
  return factor;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, id, scope] = process.argv.slice(2);
  if (!process.stdout.isTTY || !process.stdin.isTTY) throw Error('Use a private interactive terminal');
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    if (command === 'list') {
      const { rows } = await db.query(
        'SELECT a.account_id,a.name,a.granted_at,a.expires_at,f.scope FROM admins a LEFT JOIN staff_factors f ON (f.account_id,f.granted_at)=(a.account_id,a.granted_at) WHERE a.expires_at>now() AND a.revoked_at IS NULL ORDER BY a.granted_at DESC',
      );
      console.table(rows);
    } else if (command === 'enroll' && id && scope) {
      const factor = await enrollStaff(db, process.env.STAFF_AUTH_KEY, id, scope);
      console.log(
        'Private authenticator setup. Enter the following key in the authenticator now. Use TOTP, 6 digits, SHA1 and 30 seconds.',
      );
      console.log(factor.secret.base32);
    } else throw Error('Use list or enroll <active account UUID> <catalogue|network|orders|full>');
  } finally {
    await db.end();
  }
}
