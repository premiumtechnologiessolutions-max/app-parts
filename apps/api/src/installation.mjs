import { country } from '../../../packages/domain/src/market.mjs';
/** @param {Pick<import('pg').PoolClient,'query'>} db @param {string} code @param {{production:boolean,demo:boolean}|null} [runtime] */
export async function verifyInstallation(db, code, runtime = null) {
  const expected = country(code);
  const checkMode = expected.code === 'LB' && runtime !== null;
  /** @type {{rows:Array<{code:string,mode?:string}>}} */
  const { rows } = await db.query(
    checkMode
      ? 'SELECT code,(SELECT mode FROM installation_mode) AS mode FROM installation_market'
      : 'SELECT code FROM installation_market',
  );
  if (rows.length !== 1 || rows[0].code !== expected.code) throw new Error('Database market mismatch');
  if (checkMode) {
    const mode = rows[0].mode;
    if (runtime.production ? mode !== 'live' : mode === 'live' || (mode === 'demo' && !runtime.demo))
      throw new Error('Database mode mismatch. Check NODE_ENV, DEMO_DATA and the selected database.');
  }
}
