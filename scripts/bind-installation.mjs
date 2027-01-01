// Only the preparation role can bind a Lebanese database. Concurrent seed and live
// preparation serialize on the singleton. A second statement sees the winning insert.
export async function bindInstallation(db, mode) {
  await db.query(
    "INSERT INTO installation_mode(mode) SELECT $1 FROM installation_market WHERE code='LB' ON CONFLICT DO NOTHING",
    [mode],
  );
  const { rows } = await db.query('SELECT mode FROM installation_mode');
  if (rows.length !== 1 || rows[0].mode !== mode)
    throw Error('Database mode mismatch. Use separate Lebanese databases for live and demo.');
}
