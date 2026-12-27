// Usage: APP_DB_PASSWORD=… node scripts/grant-app.mjs
// Gives the running app a database role of its own, `app_web`, that can do what the screens need and nothing else:
// it owns no table, so it cannot change, empty or drop one, and it can add to the records but not rewrite them.
// Run after every migration as the owner. Safe to repeat. A table that is missing here is closed to the app.
import pg from 'pg';
import { country } from '../packages/domain/src/market.mjs';
import { verifyInstallation } from '../apps/api/src/installation.mjs';
const code = country(process.env.MARKET_CODE ?? 'LB').code;
const role = code === 'LB' ? 'app_web' : 'preview_' + code.toLowerCase();

import { rights, grantTables } from './table-rights.mjs';
const password = process.env.APP_DB_PASSWORD;
if (!/^[A-Za-z0-9_-]{24,}$/.test(password ?? '')) {
  console.error('APP_DB_PASSWORD must be at least 24 letters and digits');
  process.exit(1);
}
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await verifyInstallation(db, code);
  await db.query('BEGIN');
  await db.query("SELECT pg_advisory_xact_lock(hashtext('app-parts-role'))");
  const { rowCount } = await db.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [role]);
  // The password was checked above to hold nothing that could end a string.
  await db.query(
    `${rowCount ? 'ALTER' : 'CREATE'} ROLE ${role} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD '${password}'`,
  );
  await grantTables(db, code, role);
  await db.query('COMMIT');
  console.log(`${role} may use ${code === 'LB' ? Object.keys(rights).length : 1} tables`);
} finally {
  await db.end();
}
