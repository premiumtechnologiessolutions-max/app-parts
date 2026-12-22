// Fictional catalogue for development and demos. Makers, part numbers, prices and suppliers are invented;
// the API labels the whole app as demo data when DEMO_DATA=1.
import { createHash } from 'node:crypto';
import pg from 'pg';
import { kinds } from '../packages/domain/src/taxonomy.mjs';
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
const cars = [
  ['Toyota', 'تويوتا', 'Corolla', 'كورولا', 'sedan', [2001, 2016], '1.6'],
  ['Toyota', 'تويوتا', 'Hilux', 'هايلوكس', 'pickup', [2019], '2.7'],
  ['Toyota', 'تويوتا', 'Land Cruiser Prado', 'برادو', 'suv', [2018], '2.7'],
  ['Nissan', 'نيسان', 'Sunny', 'صني', 'sedan', [2016, 2019], '1.5'],
  ['Nissan', 'نيسان', 'Patrol', 'باترول', 'suv', [2017], '4.0'],
  ['Kia', 'كيا', 'Picanto', 'بيكانتو', 'hatch', [2015, 2018], '1.2'],
  ['Kia', 'كيا', 'Rio', 'ريو', 'sedan', [2019], '1.4'],
  ['Kia', 'كيا', 'Sportage', 'سبورتاج', 'suv', [2020], '2.0'],
  ['Hyundai', 'هيونداي', 'Elantra', 'إلنترا', 'sedan', [2018], '1.6'],
  ['Hyundai', 'هيونداي', 'i10', 'i10', 'hatch', [2018], '1.2'],
  ['Hyundai', 'هيونداي', 'Tucson', 'توسان', 'suv', [2019], '2.0'],
  ['BMW', 'بي أم دبليو', '3 Series', 'الفئة 3', 'sedan', [2006, 2014], '2.0'],
  ['BMW', 'بي أم دبليو', 'X5', 'X5', 'suv', [2006], '3.0'],
  ['Mercedes-Benz', 'مرسيدس', 'C-Class', 'C-Class', 'sedan', [2012, 2018], '1.8'],
  ['Volkswagen', 'فولكسفاغن', 'Golf', 'غولف', 'hatch', [2008, 2015], '1.4'],
  ['Honda', 'هوندا', 'CR-V', 'CR-V', 'suv', [2018], '2.4'],
  ['Mitsubishi', 'ميتسوبيشي', 'L200', 'L200', 'pickup', [2019], '2.4'],
  ['Mitsubishi', 'ميتسوبيشي', 'Lancer', 'لانسر', 'sedan', [2016], '1.6'],
];
const makers = ['Demo Arz', 'Demo Litani', 'Demo Qadisha'];
const suppliers = ['مورّد تجريبي، الدورة', 'مورّد تجريبي، صيدا', 'مورّد تجريبي، زحلة'];
const price = {
  brake_pads: 2800,
  brake_disc: 4500,
  battery: 8500,
  oil_filter: 700,
  air_filter: 1100,
  spark_plug: 900,
  drive_belt: 1900,
  headlamp: 9500,
  shock_absorber: 6200,
  tyre: 6800,
  muffler: 7800,
};
const spec = {
  brake_pads: ['طقم أمامي، 4 قطع', 'Front set, 4 pads'],
  brake_disc: ['أمامي، حبتين', 'Front pair'],
  battery: ['12 فولت', '12 volt'],
  oil_filter: ['حبّة', 'Single'],
  air_filter: ['حبّة', 'Single'],
  spark_plug: ['طقم 4', 'Set of 4'],
  drive_belt: ['حبّة', 'Single'],
  headlamp: ['جهة وحدة', 'One side'],
  shock_absorber: ['أمامي، حبّة', 'Front, single'],
  tyre: ['حبّة', 'Single'],
  muffler: ['خلفي', 'Rear'],
};
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const put = (sql, args) => db.query(sql + ' ON CONFLICT DO NOTHING', args);
try {
  await db.query('BEGIN');
  const variants = [];
  for (const [make, makeAr, model, modelAr, body, years, engine] of cars)
    for (const year of years) {
      const v = id(`car:${make}:${model}:${year}`);
      variants.push({ v, key: `${make}:${model}`, make });
      await put(
        'INSERT INTO vehicle_variants(id,make,model,model_year,engine_code,market,body,make_ar,model_ar) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [v, make, model, year, engine, 'LB', body, makeAr, modelAr],
      );
    }
  for (const m of makers)
    await put('INSERT INTO manufacturers(id,name) VALUES($1,$2)', [id('maker:' + m), m]);
  for (const s of suppliers)
    await put("INSERT INTO organizations(id,name,status) VALUES($1,$2,'active')", [id('org:' + s), s]);
  const clerk = id('account:clerk');
  await put('INSERT INTO accounts(id) VALUES($1)', [clerk]);
  for (const kind of Object.keys(kinds))
    for (let line = 0; line < 6; line++) {
      const key = `${kind}:${line}`,
        part = id('part:' + key),
        maker = makers[(line + roll(kind, 3)) % 3];
      await put('INSERT INTO parts(id,manufacturer_id,part_number,description,kind) VALUES($1,$2,$3,$4,$5)', [
        part,
        id('maker:' + maker),
        `DEMO-${(kind.includes('_')
          ? kind
              .split('_')
              .map(w => w[0])
              .join('')
          : kind.slice(0, 2)
        ).toUpperCase()}-${100 + line * 17}`,
        spec[kind].join(' | '),
        kind,
      ]);
      // Each part line fits a third of the cars, is ruled out for another share, and is unreviewed for the rest.
      for (const car of variants) {
        const r = (roll(car.v, 3) + line) % 3;
        const status = r === 0 ? 'verified' : r === 1 && roll(car.v + key, 2) ? 'incompatible' : null;
        if (status)
          await put(
            'INSERT INTO fitment_evidence(id,part_id,variant_id,source,revision,status,reviewed) VALUES($1,$2,$3,$4,$5,$6,true)',
            [id(`fit:${key}:${car.v}`), part, car.v, 'demo', '1', status],
          );
      }
      for (let s = 0; s < 3; s++) {
        if (roll(key + s, 4) === 0) continue;
        const offer = id(`offer:${key}:${s}`),
          condition = roll(key + s + 'c', 5) === 0 ? 'used' : 'new';
        const cents =
          Math.round(
            (price[kind] * (0.85 + roll(key + s + 'p', 50) / 100) * (condition === 'used' ? 0.55 : 1)) / 50,
          ) * 50;
        await put('INSERT INTO inventory(offer_id,on_hand) VALUES($1,$2)', [
          offer,
          2 + roll(key + s + 'q', 14),
        ]);
        await put(
          "INSERT INTO supplier_offers(id,organization_id,part_id,condition,currency,unit_minor,status) VALUES($1,$2,$3,$4,'USD',$5,'active')",
          [offer, id('org:' + suppliers[s]), part, condition, cents],
        );
        // Some suppliers say what their part fits. That never becomes reviewed evidence.
        for (const car of variants)
          if (roll(car.v + offer, 4) === 0)
            await put(
              'INSERT INTO supplier_fitment(organization_id,part_id,variant_id,actor_id) VALUES($1,$2,$3,$4)',
              [id('org:' + suppliers[s]), part, car.v, clerk],
            );
      }
    }
  await db.query('COMMIT');
  console.log(`Demo catalogue ready: ${variants.length} cars, ${Object.keys(kinds).length * 6} parts`);
} catch (e) {
  await db.query('ROLLBACK');
  throw e;
} finally {
  await db.end();
}
