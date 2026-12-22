// Puts the cars of packages/catalog into the database. Real data, safe to repeat, and right for production.
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { variants } from '../packages/catalog/variants.mjs';

/** Adds what is new, corrects names and bodies, and hides what left the catalogue without breaking any garage. */
export async function importCars(db, lastYear = new Date().getFullYear() + 1) {
  const cars = [...variants(lastYear)];
  await db.query(
    `INSERT INTO vehicle_variants(id,make,model,model_year,engine_code,market,body,make_ar,model_ar,source)
     SELECT id,make,model,model_year,'','LB',body,make_ar,model_ar,source
     FROM jsonb_to_recordset($1::jsonb) AS x(id uuid,make text,model text,model_year integer,body text,make_ar text,model_ar text,source text)
     ON CONFLICT(id) DO UPDATE SET body=excluded.body,make_ar=excluded.make_ar,model_ar=excluded.model_ar,source=excluded.source,listed=true`,
    [JSON.stringify(cars)],
  );
  const { rowCount: hidden } = await db.query(
    'UPDATE vehicle_variants SET listed=false WHERE source IS NOT NULL AND listed AND NOT id=ANY($1::uuid[])',
    [cars.map(c => c.id)],
  );
  return { cars: cars.length, hidden };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query('BEGIN');
    const { cars, hidden } = await importCars(db);
    await db.query('COMMIT');
    console.log(`${cars} cars ready, ${hidden} no longer listed`);
  } finally {
    await db.end();
  }
}
