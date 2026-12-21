// Applies database/migrations in order, once each, one transaction per file.
import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import pg from 'pg';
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
  let applied = 0;
  for (const name of (await readdir(dir)).filter(f => f.endsWith('.sql')).sort()) {
    const sql = await readFile(new URL(name, dir), 'utf8'),
      checksum = createHash('sha256').update(sql).digest('hex');
    if (done.has(name)) {
      if (done.get(name) !== checksum)
        throw new Error(`${name} changed after it was applied; add a new migration instead`);
      continue;
    }
    // Files carry their own BEGIN/COMMIT for psql. Drop the pair so the bookkeeping row commits with the change.
    const body = sql.replace(/^\s*BEGIN;/m, '').replace(/COMMIT;\s*$/, '');
    try {
      await db.query('BEGIN');
      await db.query(body);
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
