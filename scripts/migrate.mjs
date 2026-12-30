// Applies database/migrations in order, once each, one transaction per file.
import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import pg from 'pg';
import { country } from '../packages/domain/src/market.mjs';
import { bindInstallation } from './bind-installation.mjs';
const iso = country(process.env.MARKET_CODE ?? 'LB').code;
const live = iso === 'LB' && process.env.NODE_ENV === 'production';
if (live && process.env.DEMO_DATA === '1') throw Error('DEMO_DATA is incompatible with production');
const dir = new URL('../database/migrations/', import.meta.url);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query("SELECT pg_advisory_lock(hashtext('app-parts-migrations'))");
  await db.query(
    'CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY,checksum text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())',
  );
  const done = new Map(
    (await db.query('SELECT name,checksum FROM schema_migrations')).rows.map(r => [r.name, r.checksum]),
  );
  const bound = done.has('0057_country_binding.sql');
  if (bound) {
    const existing = await db.query('SELECT code FROM installation_market');
    if (existing.rows[0]?.code !== iso) throw new Error('Database market mismatch');
  } else if (iso !== 'LB' && done.size) throw new Error('Cannot relabel an existing database');
  const modeFile = '0074_installation_mode.sql';
  await db.query("SELECT set_config('parts.market',$1,false)", [iso]);
  let applied = 0;
  for (const name of (await readdir(dir)).filter(f => f.endsWith('.sql')).sort()) {
    const sql = await readFile(new URL(name, dir), 'utf8'),
      checksum = createHash('sha256').update(sql).digest('hex');
    if (done.has(name)) {
      if (done.get(name) !== checksum)
        throw new Error(`${name} changed after it was applied; add a new migration instead`);
      if (live && name === modeFile) await bindInstallation(db, 'live');
      continue;
    }
    // Files carry their own BEGIN/COMMIT for psql. Drop the pair so the bookkeeping row commits with the change.
    const body = sql.replace(/^\s*BEGIN;/m, '').replace(/COMMIT;\s*$/, '');
    try {
      await db.query('BEGIN');
      await db.query(body);
      if (live && name === modeFile) await bindInstallation(db, 'live');
      await db.query('INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)', [name, checksum]);
      await db.query('COMMIT');
    } catch (e) {
      await db.query('ROLLBACK');
      throw new Error(`${name}: ${e.message}`, { cause: e });
    }
    applied++;
  }
  console.log(`${applied} migration(s) applied, ${done.size} already in place`);
} finally {
  await db.end();
}
