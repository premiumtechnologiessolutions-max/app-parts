// Fictional shop for development and demos, on the real list of cars. Makers, part numbers, prices and suppliers are invented;
// the API labels the whole app as demo data when DEMO_DATA=1.
import { createHash } from 'node:crypto';
import pg from 'pg';
import { kinds } from '../packages/domain/src/taxonomy.mjs';
import { carId } from '../packages/catalog/variants.mjs';
import { importCars } from './import-cars.mjs';
import { bindInstallation } from './bind-installation.mjs';
if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo data in production');
  process.exit(1);
}
const id = key => {
  const h = createHash('sha256')
    .update('app-parts-demo:' + key)
    .digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const roll = (key, n) => parseInt(createHash('md5').update(key).digest('hex').slice(0, 8), 16) % n;
// Real cars of the catalogue. Everything the demo says about what fits them is invented.
const cars = [
  ['Toyota', 'Corolla', [2001, 2016]],
  ['Toyota', 'Hilux', [2019]],
  ['Toyota', 'Land Cruiser Prado', [2018]],
  ['Nissan', 'Sunny', [2016, 2019]],
  ['Nissan', 'Patrol', [2017]],
  ['Kia', 'Picanto', [2015, 2018]],
  ['Kia', 'Rio', [2019]],
  ['Kia', 'Sportage', [2020]],
  ['Hyundai', 'Elantra', [2018]],
  ['Hyundai', 'i10', [2018]],
  ['Hyundai', 'Tucson', [2019]],
  ['BMW', '3 Series', [2006, 2014]],
  ['BMW', 'X5', [2006]],
  ['Mercedes-Benz', 'C-Class', [2012, 2018]],
  ['Volkswagen', 'Golf', [2008, 2015]],
  ['Honda', 'CR-V', [2018]],
  ['Mitsubishi', 'L200', [2019]],
  ['Mitsubishi', 'Lancer', [2016]],
].flatMap(([make, model, years]) => years.map(year => carId(make, model, year)));
const makers = ['Demo Arz', 'Demo Litani', 'Demo Qadisha'];
const suppliers = ['مورّد تجريبي، الدورة', 'مورّد تجريبي، صيدا', 'مورّد تجريبي، زحلة'];
// Invented too. No line in Lebanon starts with 01 0, so nobody's telephone rings.
const places = [
  ['ونش تجريبي', 'mount_lebanon', 'الدورة', ['tow'], true, true],
  ['بنشرجي تجريبي', 'beirut', 'الطريق الجديدة', ['tyres', 'tow'], true, false],
  ['ميكانيسيان تجريبي', 'mount_lebanon', 'الشويفات', ['mechanic', 'oil'], false, false],
  ['كهربجي تجريبي', 'south', 'صيدا', ['electrician', 'battery', 'ac'], true, false],
  ['حدادة ودهان تجريبي', 'bekaa', 'زحلة', ['bodywork', 'glass'], false, false],
];
// Invented price in cents, and what is in the box.
const goods = {
  brake_pads: [2800, 'طقم أمامي، 4 قطع', 'Front set, 4 pads'],
  brake_disc: [4500, 'أمامي، حبتين', 'Front pair'],
  brake_caliper: [7200, 'أمامي يمين', 'Front right'],
  brake_shoes: [2600, 'طقم خلفي', 'Rear set'],
  brake_master_cylinder: [5400, 'حبّة', 'Single'],
  abs_sensor: [2400, 'أمامي شمال', 'Front left'],
  brake_fluid: [600, 'نص ليتر', 'Half a litre'],
  oil_filter: [700, 'حبّة', 'Single'],
  air_filter: [1100, 'حبّة', 'Single'],
  fuel_filter: [1300, 'حبّة', 'Single'],
  cabin_filter: [1000, 'حبّة', 'Single'],
  engine_oil: [3200, '4 ليتر', '4 litres'],
  spark_plug: [900, 'طقم 4', 'Set of 4'],
  ignition_coil: [3400, 'حبّة', 'Single'],
  drive_belt: [1900, 'حبّة', 'Single'],
  timing_belt: [4200, 'قشاط وحده', 'Belt only'],
  timing_chain: [8800, 'جنزير وحده', 'Chain only'],
  belt_tensioner: [2900, 'حبّة', 'Single'],
  valve_cover_gasket: [1200, 'حبّة', 'Single'],
  head_gasket: [3800, 'حبّة', 'Single'],
  engine_mount: [3600, 'جهة اليمين', 'Right side'],
  oxygen_sensor: [4100, 'قبل الكتاليزور', 'Before the catalytic converter'],
  crankshaft_sensor: [2300, 'حبّة', 'Single'],
  air_flow_sensor: [5200, 'حبّة', 'Single'],
  fuel_pump: [7400, 'جوّا الخزان', 'In the tank'],
  fuel_injector: [5800, 'حبّة', 'Single'],
  radiator: [9200, 'حبّة', 'Single'],
  water_pump: [4600, 'حبّة', 'Single'],
  thermostat: [1700, 'حبّة', 'Single'],
  radiator_fan: [6300, 'مروحة وموتورها', 'Fan with its motor'],
  coolant_hose: [1400, 'فوقاني', 'Upper'],
  coolant: [900, 'ليترين', '2 litres'],
  battery: [8500, '12 فولت', '12 volt'],
  alternator: [14500, 'حبّة', 'Single'],
  starter: [12800, 'حبّة', 'Single'],
  fuse: [300, 'علبة مشكّلة', 'Assorted box'],
  window_motor: [4800, 'أمامي شمال', 'Front left'],
  headlamp: [9500, 'جهة وحدة', 'One side'],
  tail_lamp: [5900, 'يمين', 'Right'],
  fog_lamp: [2700, 'حبّة', 'Single'],
  bulb: [500, 'حبتين', 'Pair'],
  shock_absorber: [6200, 'أمامي، حبّة', 'Front, single'],
  coil_spring: [4300, 'أمامي، حبّة', 'Front, single'],
  control_arm: [6700, 'أمامي تحتاني يمين', 'Front lower right'],
  ball_joint: [2200, 'حبّة', 'Single'],
  control_arm_bushing: [1100, 'حبتين', 'Pair'],
  stabilizer_link: [1500, 'أمامي، حبّة', 'Front, single'],
  wheel_bearing: [4400, 'أمامي', 'Front'],
  tie_rod_end: [1800, 'خارجي يمين', 'Outer right'],
  steering_rack: [21000, 'حبّة', 'Single'],
  steering_pump: [13500, 'حبّة', 'Single'],
  clutch_kit: [16500, 'ديسك وصحن وبيليا', 'Disc, plate and bearing'],
  gearbox_oil: [2100, 'ليتر', '1 litre'],
  cv_axle: [8900, 'أمامي يمين', 'Front right'],
  cv_boot: [1300, 'مع القفيز', 'With clamps'],
  muffler: [7800, 'خلفي', 'Rear'],
  catalytic_converter: [24000, 'حبّة', 'Single'],
  ac_compressor: [19500, 'حبّة', 'Single'],
  ac_condenser: [8600, 'حبّة', 'Single'],
  blower_motor: [5100, 'حبّة', 'Single'],
  tyre: [6800, 'حبّة', 'Single'],
  wheel_rim: [9800, 'حبّة', 'Single'],
  side_mirror: [5600, 'شمال', 'Left'],
  bumper: [11000, 'أمامي', 'Front'],
  fender: [7600, 'أمامي يمين', 'Front right'],
  bonnet: [15500, 'حبّة', 'Single'],
  windscreen: [14000, 'أمامي', 'Front'],
  wiper_blades: [1200, 'طقم حبتين', 'Pair'],
};
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
/** Adds many rows of one table at once; rows that are already there stay as they are. */
const put = (table, columns, rows) =>
  db.query(
    `INSERT INTO ${table}(${columns}) SELECT ${columns} FROM jsonb_populate_recordset(NULL::${table},$1) ON CONFLICT DO NOTHING`,
    [JSON.stringify(rows)],
  );
try {
  await db.query('BEGIN');
  await bindInstallation(db, 'demo');
  await importCars(db);
  const clerk = id('account:clerk');
  await put(
    'manufacturers',
    'id,name',
    makers.map(m => ({ id: id('maker:' + m), name: m })),
  );
  await put(
    'organizations',
    'id,name,status',
    suppliers.map(s => ({ id: id('org:' + s), name: s, status: 'active' })),
  );
  await put('accounts', 'id', [{ id: clerk }]);
  await put(
    'service_places',
    'id,kinds,name,governorate,area,phone,comes,always,state,checked_at',
    places.map(([name, governorate, area, kinds, comes, always], i) => ({
      id: id('place:' + i),
      kinds,
      name,
      governorate,
      area,
      phone: `+961100000${i}`,
      comes,
      always,
      state: 'listed',
      checked_at: new Date().toISOString(),
    })),
  );
  const parts = [],
    evidence = [],
    inventory = [],
    offers = [],
    claims = [];
  for (const [kind, k] of Object.entries(kinds))
    for (let line = 0; line < 6; line++) {
      const key = `${kind}:${line}`,
        part = id('part:' + key),
        // The last line of every body part came off a car: used, one shop, no number left to read.
        bare = k.zone === 'body' && line === 5,
        shop = roll(key, 3),
        initials = kind.includes('_')
          ? kind
              .split('_')
              .map(w => w[0])
              .join('')
          : kind.slice(0, 2);
      const [cost, ar, en] = goods[kind];
      parts.push({
        id: part,
        manufacturer_id: id('maker:' + makers[(line + roll(kind, 3)) % 3]),
        part_number: bare
          ? '~' + part
          : `DEMO-${initials.toUpperCase()}${roll(kind, 90) + 10}-${100 + line * 17}`,
        numbered: !bare,
        added_by: bare ? id('org:' + suppliers[shop]) : null,
        description: `${ar} | ${en}`,
        kind,
      });
      // Each part line fits a third of the cars, is ruled out for another share, and is unreviewed for the rest.
      if (!bare)
        for (const car of cars) {
          const r = (roll(car, 3) + line) % 3,
            status = r === 0 ? 'verified' : r === 1 && roll(car + key, 2) ? 'incompatible' : null;
          if (status)
            evidence.push({
              id: id(`fit:${key}:${car}`),
              part_id: part,
              variant_id: car,
              source: 'demo',
              revision: '1',
              status,
              reviewed: true,
            });
        }
      for (let s = 0; s < 3; s++) {
        if (bare ? s !== shop : roll(key + s, 4) === 0) continue;
        const offer = id(`offer:${key}:${s}`),
          organization_id = id('org:' + suppliers[s]),
          condition = bare || roll(key + s + 'c', 5) === 0 ? 'used' : 'new',
          share = (0.85 + roll(key + s + 'p', 50) / 100) * (condition === 'used' ? 0.55 : 1);
        inventory.push({ offer_id: offer, on_hand: bare ? 1 : 2 + roll(key + s + 'q', 14) });
        offers.push({
          id: offer,
          organization_id,
          part_id: part,
          condition,
          currency: 'USD',
          unit_minor: Math.round((cost * share) / 50) * 50,
          status: 'active',
        });
        // Some suppliers say what their part fits. That never becomes reviewed evidence.
        for (const car of cars)
          if (roll(car + offer, 4) === 0)
            claims.push({ organization_id, part_id: part, variant_id: car, actor_id: clerk });
      }
    }
  await put('parts', 'id,manufacturer_id,part_number,numbered,added_by,description,kind', parts);
  await put('fitment_evidence', 'id,part_id,variant_id,source,revision,status,reviewed', evidence);
  // Give synthetic fitment an explicit, visibly fictional source. An unattributed legacy flag is never proof.
  const demoSource = id('catalogue:demo');
  await db.query(
    `INSERT INTO catalogue_sources(id,publisher,revision,source_url,reviewed_by,review_due)
    VALUES($1,'DEMO · Test catalogue','1','https://example.test/demo',$2,now()+interval '1 year')
    ON CONFLICT DO NOTHING`,
    [demoSource, clerk],
  );
  await db.query(
    `INSERT INTO documented_fitment(evidence_id,source_id,source_locator)
    SELECT id,$1,'Synthetic fixture' FROM fitment_evidence
    WHERE id=ANY($2::uuid[]) AND source='demo' AND revision='1' AND status='verified'
    ON CONFLICT DO NOTHING`,
    [demoSource, evidence.map(e => e.id)],
  );
  await put('inventory', 'offer_id,on_hand', inventory);
  await put('supplier_offers', 'id,organization_id,part_id,condition,currency,unit_minor,status', offers);
  await put('supplier_fitment', 'organization_id,part_id,variant_id,actor_id', claims);
  await db.query('COMMIT');
  console.log(
    `Demo catalogue ready: ${parts.length} parts, ${offers.length} offers, about ${cars.length} cars`,
  );
} catch (e) {
  await db.query('ROLLBACK');
  throw e;
} finally {
  await db.end();
}
