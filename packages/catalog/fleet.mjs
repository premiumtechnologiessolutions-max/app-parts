// Historical evidence extends the selector, never the part applications.
import { readFileSync } from 'node:fs';
import { carId, variants } from './variants.mjs';
export const profiles = JSON.parse(readFileSync(new URL('./heritage.json', import.meta.url), 'utf8'));

function corolla(year) {
  const launched = [1966, 1970, 1974, 1979, 1983, 1987, 1991, 1995, 2000, 2006, 2012]
    .filter(y => y <= year)
    .at(-1);
  return {
    hint: 'Japan',
    launched,
    reference: 'https://global.toyota/en/corolla50th/history/' + (launched < 1991 ? 'era02' : 'era03') + '/',
  };
}
export function* fleetVariants(lastYear) {
  for (const row of variants(lastYear)) {
    if (row.make === 'Toyota' && row.model === 'Corolla' && row.model_year <= 2012)
      row.profile = corolla(row.model_year);
    yield row;
  }
  for (let year = 1966; year <= Math.min(lastYear, 1989); year++) {
    const profile = corolla(year);
    yield {
      id: carId('Toyota', 'Corolla', year),
      make: 'Toyota',
      make_ar: 'تويوتا',
      model: 'Corolla',
      model_ar: 'كورولا',
      model_year: year,
      body: 'sedan',
      profile,
      source: profile.reference,
    };
  }
  if (lastYear >= 1988)
    yield {
      id: carId('BMW', '5 Series', 1988),
      make: 'BMW',
      make_ar: 'بي أم دبليو',
      model: '5 Series',
      model_ar: 'الفئة 5',
      model_year: 1988,
      body: 'sedan',
      source: 'https://lb.opensooq.com/en/search/290707120',
      profile: { hint: 'advert' },
    };
  const unspecific = new Set();
  for (const { model, engine, source, ...profile } of profiles) {
    const make = 'Mercedes-Benz';
    for (
      let year = Number(profile.start.slice(0, 4));
      year <= Math.min(lastYear, Number(profile.end.slice(0, 4)));
      year++
    ) {
      const base = {
        make,
        make_ar: 'مرسيدس',
        model,
        model_ar: model,
        model_year: year,
        body: 'sedan',
        source,
      };
      const id = carId(make, model, year);
      if (!model.endsWith('-Class') && !unspecific.has(id)) {
        unspecific.add(id);
        yield { ...base, id, profile: { hint: 'family' } };
      }
      yield {
        ...base,
        engine_code: engine,
        profile,
        id: carId(make, model + '|' + profile.chassis + '|' + engine, year),
      };
    }
  }
}
