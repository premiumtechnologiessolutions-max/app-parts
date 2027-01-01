// Creates and removes only its own disposable local databases and roles.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import pg from 'pg';
import { grantTables } from '../../../scripts/table-rights.mjs';
import { verifyInstallation } from '../src/installation.mjs';
import { rehearseLive } from './rehearse-live.mjs';
const url = new URL(process.env.DATABASE_URL);
assert.notEqual(process.env.NODE_ENV, 'production');
assert.ok(['postgres:', 'postgresql:'].includes(url.protocol));
assert.ok(['localhost', '127.0.0.1'].includes(url.hostname) && !url.search && !url.hash);
const open = async uri => {
  const db = new pg.Client({ connectionString: uri.href });
  await db.connect();
  return db;
};
const owner = await open(url),
  created = [],
  roles = [],
  connections = [];
try {
  for (const code of ['LB', 'JO']) {
    const id = 'iso_' + randomUUID().replaceAll('-', ''),
      uri = new URL(url);
    uri.pathname = '/' + id;
    await owner.query('CREATE DATABASE ' + id);
    created.push(id);
    const migrate = market =>
      execFileSync(process.execPath, ['scripts/migrate.mjs'], {
        stdio: 'pipe',
        env: { ...process.env, MARKET_CODE: market, DATABASE_URL: uri.href },
      });
    migrate(code);
    assert.match(String(migrate(code)), /^0 migration/);
    const other = code === 'LB' ? 'JO' : 'LB';
    assert.throws(() => migrate(other), /Database market mismatch/);
    const db = await open(uri);
    connections.push(db);
    await assert.rejects(verifyInstallation(db, other), /mismatch/);
    for (const q of [
      "UPDATE installation_market SET code='SA'",
      'DELETE FROM installation_market',
      'TRUNCATE installation_market CASCADE',
    ])
      await assert.rejects(db.query(q), { code: '23514' });
    await assert.rejects(
      db.query(
        "INSERT INTO vehicle_variants(id,make,model,model_year,engine_code,market) VALUES(gen_random_uuid(),'Test','Test',2019,'',$1)",
        [other],
      ),
      { code: '23503' },
    );
    const password = randomUUID();
    await db.query(`CREATE ROLE ${id} LOGIN PASSWORD '${password}'`);
    roles.push(id);
    await grantTables(db, code, id);
    const login = new URL(uri);
    login.username = id;
    login.password = password;
    const app = await open(login);
    connections.push(app);
    await verifyInstallation(app, code);
    if (code === 'LB') {
      await rehearseLive(db, app, uri, login);
      await assert.rejects(app.query('SELECT evidence_ref FROM service_mandates'), { code: '42501' });
      await assert.rejects(app.query('INSERT INTO catalogue_sources DEFAULT VALUES'), { code: '42501' });
    }
    await assert.rejects(app.query('DELETE FROM installation_market'), { code: '42501' });
    await assert.rejects(app.query('INSERT INTO roadside_requests DEFAULT VALUES'), { code: '42501' });
    for (const table of [
      'orders',
      'accounts',
      'inventory',
      'supplier_offers',
      'vehicles',
      'insurer_scores',
    ]) {
      const read = app.query('SELECT 1 FROM ' + table + ' LIMIT 1');
      if (code === 'LB') await read;
      else await assert.rejects(read, { code: '42501' });
    }
    if (code === 'LB') await assert.rejects(app.query('UPDATE order_cases SET id=id'), { code: '42501' });
    const foreign = created.find(name => name !== id);
    if (foreign) {
      login.pathname = '/' + foreign;
      const wrong = await open(login);
      connections.push(wrong);
      await assert.rejects(wrong.query('SELECT 1 FROM public.orders'), { code: '42501' });
    }
    console.log(
      code,
      'repeatable migrations, immutable identity, relational isolation, least privilege passed',
    );
  }
} finally {
  await Promise.all(connections.map(c => c.end()));
  try {
    for (const id of created) await owner.query('DROP DATABASE ' + id);
    for (const id of roles) await owner.query('DROP ROLE ' + id);
  } finally {
    await owner.end();
  }
}
