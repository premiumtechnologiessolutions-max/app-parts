import { country } from '../../../packages/domain/src/market.mjs';
export async function verifyInstallation(db, code) {
  const expected = country(code);
  const { rows } = await db.query('SELECT code FROM installation_market');
  if (rows.length !== 1 || rows[0].code !== expected.code) throw new Error('Database market mismatch');
}
