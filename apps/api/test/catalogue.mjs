// Real PostgreSQL. Test data, reservations and orders are rolled back together.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createShop } from '../src/shop.mjs';
import { createCustomer } from '../src/customer.mjs';
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query('BEGIN');
  const [maker, variant, actor, accountId, car, claimant, other] = Array.from({ length: 7 }, () =>
    randomUUID(),
  );
  const prefix = maker.slice(0, 10);
  await db.query('INSERT INTO accounts(id) VALUES ($1),($2)', [actor, accountId]);
  await db.query(
    "INSERT INTO organizations(id,name,status,phone) VALUES ($1,$3,'active','+96101234567'),($2,$4,'active','+96101234568')",
    [claimant, other, 'Alpha ' + prefix, 'Beta ' + prefix],
  );
  await db.query("INSERT INTO memberships(account_id,organization_id,role) VALUES ($1,$2,'supplier')", [
    actor,
    claimant,
  ]);
  await db.query('INSERT INTO manufacturers(id,name) VALUES($1,$2)', [maker, prefix]);
  await db.query(
    "INSERT INTO vehicle_variants(id,make,model,model_year,engine_code,market) VALUES ($1,$2,'Test',2016,'','LB')",
    [variant, prefix],
  );
  await db.query('INSERT INTO vehicles(id,owner_id,variant_id) VALUES($1,$2,$3)', [car, accountId, variant]);
  const { rows: parts } = await db.query(
    "INSERT INTO parts(id,manufacturer_id,part_number,description,kind) SELECT gen_random_uuid(),$1,$2||i,'Fixture','brake_pads' FROM generate_series(1,63) i RETURNING id",
    [maker, prefix],
  );
  const id = parts[0].id;
  const offer = async (org, condition, price, part = id) => {
    const key = randomUUID();
    await db.query('INSERT INTO inventory(offer_id,on_hand) VALUES ($1,3)', [key]);
    await db.query(
      "INSERT INTO supplier_offers(id,organization_id,part_id,condition,currency,unit_minor,status) VALUES($1,$2,$3,$4,'USD',$5,'active')",
      [key, org, part, condition, price],
    );
    return key;
  };
  for (const p of parts) await offer(other, 'new', 800, p.id);
  for (let i = 0; i < 51; i++) await offer(other, 'used', 900);
  const last = await offer(claimant, 'used', 1750);
  await db.query(
    'INSERT INTO supplier_fitment(organization_id,part_id,variant_id,actor_id) VALUES($1,$2,$3,$4)',
    [claimant, id, variant, actor],
  );
  const shop = createShop(db);
  const find = options => shop.parts(new URLSearchParams({ q: prefix, variant, ...options }));
  const detail = options => shop.part(id, new URLSearchParams({ variant, ...options }));
  const a = await find({ condition: 'new' }),
    b = await find({ condition: 'new', page: 2 });
  assert.deepEqual([a.items.length, a.truncated, b.items.length, b.truncated], [60, true, 3, false]);
  const all = [...a.items, ...b.items];
  assert.equal(new Set(all.map(x => x.id)).size, 63);
  assert.ok(all.every(x => x.fit === 'unknown' && !x.claim));
  assert.equal((await find({ condition: 'new', fit: 'mine' })).items.length, 0);
  const [match] = (await find({ condition: 'used', fit: 'mine' })).items;
  assert.deepEqual(
    [match.offers, match.fromMinor, match.fit, match.claim.offer, match.prices.used],
    [1, '1750', 'claimed', last, '1750'],
  );
  const one = await detail(),
    two = await detail({ condition: 'used', page: 2 });
  assert.deepEqual(
    [one.groups.used.offers, one.groups.used.truncated, two.groups.used.page, two.groups.used.truncated],
    [52, true, 2, false],
  );
  const used = [...one.offers, ...two.offers].filter(o => o.condition === 'used');
  assert.equal(new Set(used.map(o => o.id)).size, 52);
  assert.equal(used.filter(o => o.fit === 'claimed').length, 1);
  assert.equal(used.at(-1).id, last);
  assert.equal(one.fitBasis, 'supplier');
  const selected = (await detail({ offer: last })).offers.find(x => x.id === last);
  assert.equal(selected.fit, 'claimed');
  const customer = createCustomer(db);
  const order = {
    requestId: randomUUID(),
    offerId: last,
    vehicleId: car,
    variantId: variant,
    quantity: 1,
    version: selected.version,
    fullName: 'Fixture',
    phone: '76 123 456',
    governorate: 'beirut',
    address: 'Fixture street',
  };
  const placed = await customer.placeOrder({ accountId }, order);
  assert.deepEqual(await customer.placeOrder({ accountId }, order), placed);
  assert.equal(
    (await db.query('SELECT selected_vehicle FROM cod_orders WHERE order_id=$1', [placed.id])).rows[0]
      .selected_vehicle,
    car,
  );
  const getOrder = () => customer.order({ accountId }, placed.id);
  assert.equal((await getOrder()).vehicleId, car);
  assert.equal((await customer.orders({ accountId }))[0].vehicleId, car);
  const supplierOrder = (await customer.supplierOrders({ accountId: actor })).find(x => x.id === placed.id);
  assert.ok(supplierOrder);
  assert.ok(!Object.hasOwn(supplierOrder, 'vehicleId'));
  assert.ok(!Object.hasOwn(supplierOrder, 'installation'));
  assert.ok(!JSON.stringify(supplierOrder).includes(car));
  await db.query('SAVEPOINT archived_vehicle');
  await customer.removeVehicle({ accountId }, car);
  assert.equal((await getOrder()).vehicleId, null);
  await db.query('ROLLBACK TO archived_vehicle');
  const source = randomUUID(),
    evidenceId = randomUUID();
  await db.query(
    "INSERT INTO catalogue_sources(id,publisher,revision,source_url,reviewed_by,review_due) VALUES($1,'Fixture','1','https://example.test',$2,now()+interval '1 day')",
    [source, actor],
  );
  await db.query("INSERT INTO part_references VALUES($1,$2,'OEM-UNIQUE-TEST','oem')", [id, source]);
  await db.query("UPDATE parts SET description='Left' WHERE id=$1", [id]);
  shop.changed();
  assert.equal((await find({ q: 'OEM-UNIQUE-TEST', side: 'left' })).items[0].id, id);
  assert.equal((await find({ q: 'OEM-UNIQUE-TEST', side: 'right' })).items.length, 0);
  await db.query(
    "INSERT INTO fitment_evidence(id,part_id,variant_id,source,revision,status,reviewed) VALUES($1,$2,$3,'fixture','1','verified',true)",
    [evidenceId, id, variant],
  );
  // A legacy flag cannot elevate any offer. The one supplier's own claim stays on its offer.
  const unsupported = async () => {
    const result = await detail({ offer: last });
    assert.equal(result.fitBasis, 'supplier');
    assert.equal(result.offers.find(x => x.id === last).fit, 'claimed');
    assert.ok(
      result.offers.filter(x => x.id !== last).every(x => x.fit === 'unknown' && x.fitBasis === 'unverified'),
    );
    assert.equal(result.fitReview, undefined);
    assert.equal((await find({ fit: 'reviewed' })).items.length, 0);
    assert.equal((await find({ fit: 'mine', condition: 'new' })).items.length, 0);
  };
  await unsupported();
  await db.query("INSERT INTO documented_fitment VALUES($1,$2,'Test page')", [evidenceId, source]);
  await db.query(
    "INSERT INTO part_references VALUES($1,$2,'ZX-001234-B','oem'),($3,$2,'AZX-001234-B-extra','manufacturer')",
    [id, source, parts[1].id],
  );
  const checked = await detail();
  assert.equal(checked.fitBasis, 'documented');
  assert.deepEqual(Object.keys(checked.fitReview).sort(), ['basis', 'publisher', 'reviewedAt', 'revision']);
  assert.equal(checked.fitReview.publisher, 'Fixture');
  assert.equal(checked.references.length, 2);
  assert.ok(!JSON.stringify(checked).includes(actor));
  assert.deepEqual(
    (await find({ fit: 'reviewed' })).items.map(x => x.id),
    [id],
  );
  for (const q of ['ZX-001234-B', 'zx001234b', 'ZX ٠٠١٢٣٤ B', 'ZX/۰۰۱۲۳۴/B']) {
    const [hit] = (await find({ q })).items;
    assert.equal(hit.id, id, q);
    assert.deepEqual(hit.matchedReference, { kind: 'oem', value: 'ZX-001234-B', exact: true });
    assert.equal(hit.offers, 53);
  }
  const compact = await find({ q: 'zx1234b' });
  assert.equal(compact.items.length, 0, 'preserve leading zeros');
  const fragments = await find({ q: '001234-B' });
  assert.equal(fragments.items.length, 2);
  assert.ok(fragments.items.every(x => !x.matchedReference.exact));
  assert.deepEqual(
    (await find({ q: 'ZX-001234-B', variant: '' })).items.map(x => x.id),
    [id, parts[1].id],
  );
  assert.equal((await find({ q: 'ZX%001234-B' })).items.length, 0);
  await db.query('UPDATE catalogue_sources SET withdrawn_at=now() WHERE id=$1', [source]);
  await unsupported();
  assert.deepEqual((await detail()).references, []);
  assert.equal((await find({ q: 'ZX-001234-B' })).items.length, 0);
  await db.query(
    "UPDATE catalogue_sources SET withdrawn_at=NULL,reviewed_at=now()-interval '3 days',review_due=now()-interval '1 day' WHERE id=$1",
    [source],
  );
  await unsupported();
  assert.equal((await find({ q: 'zx001234b' })).items.length, 0);
  await db.query('UPDATE fitment_evidence SET reviewed_by=$2,reviewed_at=now() WHERE id=$1', [
    evidenceId,
    actor,
  ]);
  const reviewer = (await detail()).fitReview;
  assert.deepEqual(Object.keys(reviewer).sort(), ['basis', 'reviewedAt']);
  assert.equal(reviewer.basis, 'reviewer');
  assert.equal((await find({ fit: 'reviewed' })).items[0].fitBasis, 'reviewer');
  // A contradictory active negative must still block purchase, including by direct link.
  await db.query(
    "INSERT INTO fitment_evidence(id,part_id,variant_id,source,revision,status,reviewed) VALUES(gen_random_uuid(),$1,$2,'fixture','a','incompatible',true)",
    [id, variant],
  );
  shop.changed();
  assert.equal((await find({ condition: 'used' })).items.length, 0);
  assert.equal((await detail({ offer: last })).fit, 'incompatible');
  assert.equal((await detail()).fitBasis, 'incompatible');
  await db.query('SAVEPOINT before_incompatible_order');
  await assert.rejects(
    customer.placeOrder({ accountId }, { ...order, requestId: randomUUID() }),
    e => e.status === 409 && e.code === 'WRONG_FIT',
  );
  await db.query('ROLLBACK TO before_incompatible_order');
  assert.equal(
    (await db.query('SELECT reserved FROM inventory WHERE offer_id=$1', [last])).rows[0].reserved,
    '1',
  );
  console.log(
    '63 parts, 52 used offers, reference ranking, source expiry and withdrawal, exact claims, direct checkout, replay and fitment change passed',
  );
} finally {
  await db.query('ROLLBACK');
  await db.end();
}
