// Many people at once on one offer, against a real PostgreSQL. One request at a time never meets the locks that
// this is about. It makes its own database next to DATABASE_URL's, so that role must be allowed to create one.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createCustomer } from '../src/customer.mjs';
import { createSupplierDesk } from '../src/supplier-desk.mjs';
import { createAdmin } from '../src/admin.mjs';

const name = 'race_' + randomUUID().replaceAll('-', '');
const url = new URL(process.env.DATABASE_URL);
const admin = new pg.Client({ connectionString: url.href });
await admin.connect();
await admin.query(`CREATE DATABASE ${name}`);
url.pathname = '/' + name;
// As the server runs it: ten connections and five seconds for a statement.
const pool = new pg.Pool({ connectionString: url.href, max: 10, statement_timeout: 5000 });
// Dropping the database at the end cuts connections that are still closing. A query that fails is still reported.
pool.on('error', () => {});

const id = randomUUID;
const ids = n => Array.from({ length: n }, id);
/** What each call came to: 'ok', the code the customer's screen explains, or the raw error nobody planned for. */
async function outcomes(calls) {
  const tally = {};
  for (const r of await Promise.allSettled(calls)) {
    const what =
      r.status === 'fulfilled' ? 'ok' : r.reason.status ? r.reason.code : `UNPLANNED ${r.reason.message}`;
    tally[what] = (tally[what] ?? 0) + 1;
  }
  return tally;
}
const planned = (tally, allowed) => {
  for (const what of Object.keys(tally)) assert.ok(allowed.includes(what), JSON.stringify(tally));
};

try {
  const migrate = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('../../../scripts/migrate.mjs', import.meta.url))],
    {
      env: { ...process.env, DATABASE_URL: url.href },
      encoding: 'utf8',
    },
  );
  assert.equal(migrate.status, 0, migrate.stderr);

  const customer = createCustomer(pool),
    desk = createSupplierDesk(pool),
    admin = createAdmin(pool),
    [shop, maker, part, clerk] = ids(4);
  await pool.query('INSERT INTO accounts(id) VALUES($1)', [clerk]);
  await pool.query(
    "INSERT INTO organizations(id,name,status,phone) VALUES($1,'Race fixture','active','+96101234567')",
    [shop],
  );
  await pool.query("INSERT INTO memberships(account_id,organization_id,role) VALUES($1,$2,'supplier')", [
    clerk,
    shop,
  ]);
  await pool.query("INSERT INTO manufacturers(id,name) VALUES($1,'Race fixture')", [maker]);
  await pool.query(
    "INSERT INTO parts(id,manufacturer_id,part_number,description) VALUES($1,$2,'RACE','Fixture')",
    [part, maker],
  );
  const newOffer = async stock => {
    const offer = id();
    await pool.query('INSERT INTO inventory(offer_id,on_hand) VALUES($1,$2)', [offer, stock]);
    await pool.query(
      "INSERT INTO supplier_offers(id,organization_id,part_id,condition,currency,unit_minor,status) VALUES($1,$2,$3,'new','USD',1200,'active')",
      [offer, shop, part],
    );
    return offer;
  };
  const newBuyers = async n => {
    const buyers = ids(n);
    await pool.query('INSERT INTO accounts(id) SELECT unnest($1::uuid[])', [buyers]);
    return buyers;
  };
  const order = (accountId, offerId, phone, more) =>
    customer.placeOrder(
      { accountId },
      {
        requestId: id(),
        offerId,
        quantity: 1,
        version: 0,
        fullName: 'Race Fixture',
        phone: '70' + String(100000 + phone),
        governorate: 'beirut',
        address: 'Hamra, fixture street',
        ...more,
      },
    );
  const stock = async offer =>
    (await pool.query('SELECT on_hand::int,reserved::int FROM inventory WHERE offer_id=$1', [offer])).rows[0];
  let phone = 0;

  for (let round = 0; round < 5; round++) {
    const offer = await newOffer(4),
      tally = await outcomes((await newBuyers(20)).map(b => order(b, offer, phone++)));
    assert.deepEqual(
      tally,
      { ok: 4, OFFER_CHANGED: 16 },
      'every piece sells once, and the others are told so',
    );
    assert.deepEqual(await stock(offer), { on_hand: 4, reserved: 4 });
  }
  console.log('Twenty buyers, four pieces: four orders and sixteen clear answers, five times over');

  for (let round = 0; round < 5; round++) {
    const offer = await newOffer(20),
      buyers = await newBuyers(16);
    const [orders, changes] = await Promise.all([
      outcomes(buyers.map(b => order(b, offer, phone++))),
      outcomes([
        desk.save({ accountId: clerk }, offer, { version: 0, seen: 20, price: '15', stock: '20', fits: [] }),
        desk.setStatus({ accountId: clerk }, offer, { version: 0, status: 'paused' }),
        desk.setStatus({ accountId: clerk }, offer, { version: 0, status: 'paused' }),
      ]),
    ]);
    planned(orders, ['ok', 'OFFER_CHANGED']);
    planned(changes, ['ok', 'OFFER_CONFLICT']);
    assert.equal(changes.ok, 1, 'one change wins and the others are asked to look again');
    assert.equal((await stock(offer)).reserved, orders.ok ?? 0);
  }
  console.log('A supplier changes the offer while it sells: nobody is left without an answer');

  {
    const offer = await newOffer(4),
      [buyer] = await newBuyers(1),
      requestId = id(),
      mine = phone++;
    const answers = await Promise.all(
      Array.from({ length: 8 }, () => order(buyer, offer, mine, { requestId })),
    );
    assert.equal(new Set(answers.map(a => a.id)).size, 1, 'pressing again is the same order');
    assert.equal((await stock(offer)).reserved, 1);
  }
  console.log('One buyer pressing eight times: one order');

  {
    const offer = await newOffer(6),
      first = await newBuyers(6),
      placed = await Promise.all(first.map(b => order(b, offer, phone++)));
    const [cancelled, later] = await Promise.all([
      outcomes(placed.map((o, i) => customer.cancelOrder({ accountId: first[i] }, o.id))),
      outcomes((await newBuyers(12)).map(b => order(b, offer, phone++))),
    ]);
    assert.deepEqual(cancelled, { ok: 6 });
    planned(later, ['ok', 'OFFER_CHANGED']);
    assert.equal((await stock(offer)).reserved, later.ok ?? 0, 'what was cancelled can be sold again, once');
  }
  console.log('Cancelling while others buy: the stock adds up');

  {
    // Hiding a part, selling it and changing it all want the same rows. The other half of the shop goes on.
    const [boss] = await newBuyers(1);
    await pool.query(
      "INSERT INTO admins(account_id,name,expires_at) VALUES($1,'Race',now()+interval '1 day')",
      [boss],
    );
    for (let round = 0; round < 5; round++) {
      const offer = await newOffer(20),
        placed = await order((await newBuyers(1))[0], offer, phone++);
      const [orders, hidden, others] = await Promise.all([
        outcomes((await newBuyers(12)).map(b => order(b, offer, phone++))),
        outcomes([admin.hidePart({ accountId: boss }, part, { hidden: true })]),
        outcomes([
          desk.setStatus({ accountId: clerk }, offer, { version: 0, status: 'paused' }),
          customer.confirmOrder({ accountId: clerk }, placed.id, { version: 1, delivery: '3' }),
          admin.closeOrder({ accountId: boss }, placed.id, { version: 1 }),
        ]),
      ]);
      planned(orders, ['ok', 'OFFER_CHANGED']);
      assert.deepEqual(hidden, { ok: 1 });
      planned(others, ['ok', 'OFFER_CONFLICT', 'ORDER_CONFLICT', 'ADMIN_CONFLICT']);
      const { rows } = await pool.query(
        "SELECT count(*)::int AS n FROM supplier_offers WHERE part_id=$1 AND status='active'",
        [part],
      );
      assert.equal(rows[0].n, 0, 'a hidden part is on sale nowhere');
      await admin.hidePart({ accountId: boss }, part, { hidden: false });
    }
  }
  console.log('A part is hidden while it sells: off sale everywhere, and every answer is one we planned');
} finally {
  await pool.end();
  await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
  await admin.end();
}
