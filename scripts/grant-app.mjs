// Usage: APP_DB_PASSWORD=… node scripts/grant-app.mjs
// Gives the running app a database role of its own, `app_web`, that can do what the screens need and nothing else:
// it owns no table, so it cannot change, empty or drop one, and it can add to the records but not rewrite them.
// Run after every migration as the owner. Safe to repeat. A table that is missing here is closed to the app.
import pg from 'pg';

const read = 'SELECT',
  add = 'SELECT,INSERT',
  change = 'SELECT,INSERT,UPDATE',
  all = 'SELECT,INSERT,UPDATE,DELETE';
export const rights = {
  accounts: change,
  admin_actions: add,
  admin_invites: 'SELECT,UPDATE',
  admins: change,
  car_reminders: all,
  car_shares: all,
  checkout_requests: add,
  cod_order_events: add,
  cod_orders: change,
  customer_sessions: change,
  device_codes: all,
  fitment_evidence: change,
  inventory: change,
  inventory_reservations: change,
  maintenance_records: all,
  manufacturers: add,
  memberships: all,
  missed_searches: all,
  my_contacts: all,
  odometer_readings: all,
  offer_revisions: add,
  offer_status_events: add,
  order_lines: add,
  orders: change,
  organizations: change,
  outbox: change,
  parts: change,
  phone_codes: all,
  phone_errors: all,
  place_reports: all,
  processed_events: add,
  proved_phones: add,
  push_deliveries: all,
  push_subscriptions: all,
  roadside_requests: change,
  service_places: change,
  supplier_fitment: all,
  supplier_invites: all,
  supplier_offers: change,
  vehicle_variants: read,
  vehicles: change,
  vehicle_expenses: 'SELECT,INSERT,DELETE',
};
const password = process.env.APP_DB_PASSWORD;
if (!/^[A-Za-z0-9_-]{24,}$/.test(password ?? '')) {
  console.error('APP_DB_PASSWORD must be at least 24 letters and digits');
  process.exit(1);
}
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query('BEGIN');
  await db.query("SELECT pg_advisory_xact_lock(hashtext('app-parts-role'))");
  const { rowCount } = await db.query("SELECT 1 FROM pg_roles WHERE rolname='app_web'");
  // The password was checked above to hold nothing that could end a string.
  await db.query(
    `${rowCount ? 'ALTER' : 'CREATE'} ROLE app_web LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD '${password}'`,
  );
  await db.query('REVOKE ALL ON SCHEMA public FROM PUBLIC');
  await db.query('GRANT USAGE ON SCHEMA public TO app_web');
  await db.query('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM app_web');
  for (const [table, what] of Object.entries(rights)) await db.query(`GRANT ${what} ON ${table} TO app_web`);
  await db.query('GRANT SELECT ON open_phone_codes TO app_web');
  await db.query('GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO app_web');
  // Every function runs with the rights of whoever calls it, so this opens no table that is closed above.
  const { rows } = await db.query(
    "SELECT proname FROM pg_proc WHERE pronamespace='public'::regnamespace AND prosecdef",
  );
  if (rows.length) throw new Error(`Runs as its owner, so check it first: ${rows.map(r => r.proname)}`);
  await db.query('GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_web');
  await db.query('COMMIT');
  console.log(`app_web may use ${Object.keys(rights).length} tables`);
} finally {
  await db.end();
}
