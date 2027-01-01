// Trusted operator credentials only. A regular application login has read-only access to permits.
import pg from 'pg';
import { isUuid } from '../apps/api/src/shop.mjs';
const [action, account] = process.argv.slice(2);
if (!process.env.DATABASE_URL || !['grant', 'revoke'].includes(action) || !isUuid(account))
  throw Error('Usage: npm run owner -- grant|revoke ACTIVE_ADMIN_UUID');
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query('SELECT owner_permit($1,$2)', [account, action === 'grant']);
  console.log('Owner access updated for the current admin term.');
} finally {
  await db.end();
}
