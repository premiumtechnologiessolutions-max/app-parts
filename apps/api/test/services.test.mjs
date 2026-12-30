import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { createAppRoutes } from '../src/app-routes.mjs';

test('service directory, later openings and unavailable bookings', async t => {
  const db = await PGlite.create({ extensions: { pg_trgm } });
  t.after(() => db.close());
  const migrations = new URL('../../../database/migrations/', import.meta.url);
  for (const file of (await readdir(migrations)).filter(f => f.endsWith('.sql')).sort())
    await db.exec(await readFile(new URL(file, migrations), 'utf8'));

  const [driver, supplier, other, place, organization] = Array.from({ length: 5 }, () => randomUUID());
  const route = createAppRoutes({
    client: db,
    authenticate: req => req.account && { accountId: req.account },
  });
  async function call(path, { account, input, status = 200 } = {}) {
    const req = Object.assign(input ? Readable.from([Buffer.from(JSON.stringify(input))]) : {}, {
      method: input ? 'POST' : 'GET',
      url: '/v1/' + path,
      account,
      headers: input ? { 'content-type': 'application/json' } : {},
    });
    const response = await route(req);
    assert.equal(response.status, status, path);
    return response.body.data ?? response.body.error;
  }
  await db.query('INSERT INTO accounts(id) VALUES ($1),($2),($3)', [driver, supplier, other]);
  await db.query("INSERT INTO organizations(id,name,status) VALUES ($1,'Workshop','active')", [organization]);
  await db.query("INSERT INTO memberships VALUES ($1,$2,'supplier')", [supplier, organization]);
  await db.query(
    `INSERT INTO service_places(id,kinds,name,governorate,area,phone,comes,state,checked_at)
 VALUES ($1,ARRAY['oil','ac'],'Workshop','beirut','Beirut','+96171234567',true,'listed',now())`,
    [place],
  );
  await db.query(`INSERT INTO service_places(kinds,name,governorate,area,phone,state,checked_at)
 SELECT ARRAY['oil'],'Workshop '||n,'beirut','Beirut','+96176'||lpad(n::text,6,'0'),'listed',now()
 FROM generate_series(1,61) n`);

  const directory = 'shop/places?kind=oil&governorate=beirut';
  const first = await call(directory);
  const second = await call(directory + '&page=2');
  assert.equal(first.page, 1);
  assert.equal(first.more, true);
  assert.equal(first.places.length, 60);
  assert.equal(first.places[0].id, place);
  assert.equal(second.page, 2);
  assert.equal(second.more, false);
  assert.equal(second.places.length, 2);
  assert.equal(second.kinds.oil, 62);
  assert.equal(new Set([...first.places, ...second.places].map(p => p.id)).size, 62);
  await call(directory + '&page=0', { status: 400 });

  async function permit() {
    const result = await db.query(
      `INSERT INTO service_mandates(place_id,organization_id,listing_checked_at,approved_by,evidence_ref,expires_at)
 SELECT id,$2,checked_at,$3,'LOCAL-TEST',now()+interval '14 days' FROM service_places WHERE id=$1 RETURNING id`,
      [place, organization, other],
    );
    return result.rows[0].id;
  }
  const mandate = await permit();
  const time = new Date(Date.now() + 3 * 86400000);
  const day = time.toLocaleDateString('sv-SE', { timeZone: 'Asia/Beirut' });
  const publish = (permitId, hour, kind = 'oil') =>
    call(`supplier/places/${permitId}/slots`, { account: supplier, input: { day, hour, kind } });
  const slots = [];
  for (let hour = 8; hour < 18; hour++) slots.push((await publish(mandate, hour)).id);
  await publish(mandate, 18, 'ac');

  const placeWithSlots = (await call(directory)).places[0];
  assert.equal(placeWithSlots.moreOpenings, true);
  assert.deepEqual(
    placeWithSlots.openings.map(s => s.id),
    slots.slice(0, 8),
  );
  const visit = (id, state, account = driver, status = 200) =>
    call(`${account === supplier ? 'supplier' : 'me'}/visits/${id}`, { account, input: { state }, status });
  const old = slots[7];
  await visit(old, 'requested');
  await visit(old, 'accepted', supplier);

  const slotPage = `shop/places/${place}/slots?kind=oil&after=${old}`;
  const later = await call(slotPage);
  assert.deepEqual(
    later.openings.map(s => s.id),
    slots.slice(8),
  );
  assert.equal(later.more, false);
  await call(`shop/places/${place}/slots?after=invalid`, { status: 400 });

  const booking = async () => (await call('me/visits', { account: driver })).find(v => v.id === old);
  await db.query("UPDATE organizations SET status='suspended' WHERE id=$1", [organization]);
  assert.equal((await booking()).state, 'unavailable');
  assert.equal((await booking()).canRelease, true);
  assert.deepEqual((await call(slotPage)).openings, []);
  await db.query("UPDATE organizations SET status='active' WHERE id=$1", [organization]);
  assert.equal((await booking()).state, 'accepted');
  assert.equal((await booking()).canRelease, false);

  await db.query('UPDATE service_mandates SET revoked_at=now() WHERE id=$1', [mandate]);
  const replacement = await publish(await permit(), 15);
  assert.equal((await booking()).state, 'unavailable');
  await visit(replacement.id, 'requested', driver, 409);
  await visit(old, 'cancelled', other, 409);
  await visit(old, 'cancelled');
  assert.equal((await booking()).state, 'cancelled');
  assert.equal((await booking()).canRelease, false);
  assert.equal((await visit(replacement.id, 'requested')).state, 'requested');
  const history = await db.query('SELECT state FROM visit_history WHERE visit_id=$1 ORDER BY state', [old]);
  assert.deepEqual(
    history.rows.map(v => v.state),
    ['accepted', 'available', 'cancelled', 'requested'],
  );
});
