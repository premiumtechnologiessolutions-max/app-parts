// Turns cars.json into the rows drivers choose from. cars.json is written by hand and by lookup; every car names
// its source there. Years are only narrowed where a source gives them: otherwise the driver sees every year.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const catalog = JSON.parse(readFileSync(new URL('./cars.json', import.meta.url), 'utf8'));
export const firstYear = 1990;
export const bodies = ['sedan', 'hatch', 'suv', 'pickup', 'van'];

/** The same car has the same id everywhere, so an import can be repeated and a seed can point at it. */
export function carId(make, model, year) {
  const h = createHash('sha256').update(`app-parts-car:${make}|${model}|${year}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
/** `lastYear` is the newest model year on sale, which is next year's. `to` is the last year of production, and a car
 *  built then may be registered as the next year's, so that year stays open. */
export function* variants(lastYear, { makes } = catalog) {
  for (const { make, ar, models } of makes)
    for (const m of models)
      for (
        let year = Math.max(m.from ?? firstYear, firstYear);
        year <= Math.min(m.to + 1 || lastYear, lastYear);
        year++
      )
        yield {
          id: carId(make, m.model, year),
          make,
          make_ar: ar,
          model: m.model,
          model_ar: m.ar ?? m.model,
          model_year: year,
          body: m.body,
          source: 'wikidata:' + m.wikidata,
        };
}
