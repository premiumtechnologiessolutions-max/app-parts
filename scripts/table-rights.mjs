const read = 'SELECT',
  add = 'SELECT,INSERT',
  change = 'SELECT,INSERT,UPDATE',
  all = 'SELECT,INSERT,UPDATE,DELETE';
export const rights = {
  installation_market: read,
  installation_mode: read,
  accounts: change,
  insurer_scores: all,
  admin_actions: add,
  admin_invites: 'SELECT,UPDATE',
  admins: change,
  staff_factors: 'SELECT,UPDATE(last_step,attempts,attempt_start,session_hash,valid_until)',
  car_reminders: all,
  car_shares: all,
  checkout_requests: add,
  cod_order_events: add,
  cod_deliveries: read,
  cod_balances: read,
  cod_receipts: 'SELECT,INSERT(order_id,revision,kind,amount,proof,reverses,actor_id)',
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
  // PostgreSQL requires one column for the review lock. keep_cases rejects every actual update.
  order_cases: 'SELECT,INSERT,UPDATE(id)',
  case_steps: add,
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
  roadside_requests: 'SELECT,UPDATE(state,version)',
  service_mandates:
    'SELECT(id,place_id,organization_id,listing_checked_at,approved_at,expires_at,revoked_at),INSERT(place_id,organization_id,listing_checked_at,approved_by,evidence_ref,expires_at),UPDATE(revoked_at)',
  service_visits: 'SELECT,INSERT,UPDATE(state,driver_id,changed_by,changed_at)',
  visit_history: 'INSERT',
  service_places: change,
  supplier_fitment: all,
  supplier_invites: all,
  supplier_offers: change,
  catalogue_sources: read,
  current_catalogue_sources: read,
  documented_fitment: read,
  reviewed_numbers: 'SELECT,INSERT,UPDATE(withdrawn_at)',
  current_numbers: read,
  part_references: read,
  variant_specs: read,
  part_requests: 'SELECT,INSERT,UPDATE(closed_at)',
  request_replies: add,
  request_candidates: read,
  owner_permits: read,
  insurance_terms: change,
  insurance_providers: 'SELECT,INSERT,UPDATE(name_ar,source,covers,active,valid_through,checked_at,revision)',
  listed_insurers: read,
  insurer_marks: all,
  vehicle_photos: all,
  vehicle_variants: 'SELECT,INSERT,UPDATE(make_ar,model_ar,source,profile,managed,revision,listed)',
  vehicles: change,
  vehicle_expenses: 'SELECT,INSERT,DELETE',
};
export async function grantTables(db, code, role) {
  if (!/^[a-z][a-z0-9_]{1,50}$/.test(role)) throw Error('Invalid database role');
  await db.query('REVOKE ALL ON SCHEMA public FROM PUBLIC');
  await db.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
  await db.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${role}`);
  if (code !== 'LB') {
    await db.query(`GRANT SELECT ON installation_market TO ${role}`);
  } else {
    for (const [table, what] of Object.entries(rights))
      await db.query(`GRANT ${what} ON ${table} TO ${role}`);
    await db.query(`GRANT SELECT ON open_phone_codes TO ${role}`);
    await db.query(`GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO ${role}`);
    // Every function runs with the rights of whoever calls it, so this opens no table that is closed above.
    const { rows } = await db.query(
      "SELECT proname FROM pg_proc WHERE pronamespace='public'::regnamespace AND prosecdef",
    );
    if (rows.length) throw new Error(`Runs as its owner, so check it first: ${rows.map(r => r.proname)}`);
    await db.query(`GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO ${role}`);
    await db.query(`REVOKE EXECUTE ON FUNCTION owner_permit(uuid,boolean) FROM ${role}`);
  }
}
