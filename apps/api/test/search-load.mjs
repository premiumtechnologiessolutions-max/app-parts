// Local, disposable catalogue. Exercise the real query with no memo hits and the same limits as the web pool.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { grantTables } from '../../../scripts/table-rights.mjs';
import { createShop } from '../src/shop.mjs';
import { verifyInstallation } from '../src/installation.mjs';

const url = new URL(process.env.DATABASE_URL);
assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
const count = 20000,
  concurrency = 10,
  trials = 60;
const id = 'catalogue_' + randomUUID().replaceAll('-', '');
const owner = new pg.Client({ connectionString: url.href });
await owner.connect();
let db,
  pool,
  role = false,
  created = false;
try {
  await owner.query('CREATE DATABASE ' + id);
  created = true;
  url.pathname = '/' + id;
  execFileSync(process.execPath, ['scripts/migrate.mjs'], {
    env: { ...process.env, MARKET_CODE: 'LB', DATABASE_URL: url.href },
  });
  db = new pg.Client({ connectionString: url.href });
  await db.connect();
  const password = randomUUID();
  await db.query(`CREATE ROLE ${id} LOGIN PASSWORD '${password}'`);
  role = true;
  await grantTables(db, 'LB', id);
  const [account, maker, source, organization, variant] = Array.from({ length: 5 }, () => randomUUID());
  await db.query('INSERT INTO accounts(id) VALUES($1)', [account]);
  await db.query("INSERT INTO manufacturers(id,name) VALUES($1,'Synthetic bench')", [maker]);
  await db.query(
    "INSERT INTO organizations(id,name,status,phone) VALUES($1,'Fixture','active','+96101234567')",
    [organization],
  );
  await db.query(
    "INSERT INTO vehicle_variants(id,make,model,model_year,engine_code,market) VALUES($1,'Fixture','Test',2016,'','LB')",
    [variant],
  );
  await db.query(
    "INSERT INTO catalogue_sources(id,publisher,revision,source_url,reviewed_by,review_due) VALUES($1,'Fixture','1','https://example.test',$2,now()+interval '1 day')",
    [source, account],
  );
  await db.query(
    "CREATE TEMP TABLE batch AS SELECT gen_random_uuid() AS part, gen_random_uuid() AS offer, lpad(i::text,6,'0') AS n FROM generate_series(1,$1) i",
    [count],
  );
  await db.query(
    "INSERT INTO parts(id,manufacturer_id,part_number,description,kind) SELECT part,$1,'BN-'||n||'-A','Synthetic piece '||n,'brake_pads' FROM batch",
    [maker],
  );
  await db.query("INSERT INTO part_references SELECT part,$1,'ZX-'||n||'-B','oem' FROM batch", [source]);
  await db.query('INSERT INTO inventory(offer_id,on_hand) SELECT offer,5 FROM batch');
  await db.query(
    "INSERT INTO supplier_offers(id,organization_id,part_id,condition,currency,unit_minor,status) SELECT offer,$1,part,'new','USD',1500,'active' FROM batch",
    [organization],
  );
  for (const table of [
    'parts',
    'part_references',
    'catalogue_sources',
    'inventory',
    'supplier_offers',
    'manufacturers',
    'organizations',
    'fitment_evidence',
    'supplier_fitment',
  ])
    await db.query('ANALYZE ' + table);
  url.username = id;
  url.password = password;
  pool = new pg.Pool({
    connectionString: url.href,
    max: concurrency,
    statement_timeout: 5000,
    connectionTimeoutMillis: 5000,
    onConnect: c => verifyInstallation(c, 'LB'),
  });
  const shop = createShop(pool);
  const sets = [
    ['number', n => 'BN-' + n + '-A'],
    ['reference', n => 'ZX-' + n + '-B'],
    ['fragment', n => n + '-B'],
    ['absent', n => 'E2E-2098' + n],
  ];
  console.log(
    count +
      ' synthetic parts, offers and OEM references, ' +
      concurrency +
      ' concurrent shoppers, ' +
      trials +
      ' distinct searches per group',
  );
  for (const [name, term] of sets) {
    const times = [];
    for (let batch = 0; batch < trials; batch += concurrency) {
      await Promise.all(
        Array.from({ length: concurrency }, async (_, i) => {
          const n = String(1 + (((batch + i) * 313) % count)).padStart(6, '0');
          const query = new URLSearchParams({ q: term(n) });
          if (i % 2) query.set('variant', variant);
          const started = performance.now();
          const { items, truncated } = await shop.parts(query);
          times.push(performance.now() - started);
          assert.equal(truncated, false);
          assert.deepEqual(
            items.map(x => x.partNumber),
            name === 'absent' ? [] : ['BN-' + n + '-A'],
            name,
          );
          if (items.length) assert.equal(items[0].fromMinor, '1500');
        }),
      );
    }
    times.sort((a, b) => a - b);
    const ms = p => times[Math.ceil(times.length * p) - 1].toFixed(1);
    console.log(name, 'p50', ms(0.5), 'p95', ms(0.95), 'max', ms(1), 'ms');
  }
} finally {
  try {
    await pool?.end();
    await db?.end();
    if (created) await owner.query('DROP DATABASE ' + id);
    if (role) await owner.query('DROP ROLE ' + id);
  } finally {
    await owner.end();
  }
}
