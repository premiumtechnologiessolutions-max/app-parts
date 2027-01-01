import { normalizeTerm } from './domain/taxonomy.mjs';

const only = list => (list.length === 1 ? list[0] : undefined);
/** Reads the answers so far from the address, and never asks a question that has only one answer. */
export function carAnswers(makes, query) {
  const make = makes.find(m => m.make === query.get('make')) ?? only(makes);
  const model = make && (make.models.find(m => m.model === query.get('model')) ?? only(make.models));
  return { make, model };
}
/** The same for one model's cars. `choices` are the engines on record for the year; usually there is one row. */
export function yearAnswers(cars, query) {
  const years = [...new Set(cars.map(v => v.year))];
  const year = years.find(y => String(y) === query.get('year')) ?? only(years);
  const choices = cars.filter(v => v.year === year);
  return {
    years,
    year,
    choices,
    car:
      choices.find(v => v.id === query.get('variant')) ??
      (choices.filter(v => v.engine === query.get('engine')).length === 1
        ? choices.find(v => v.engine === query.get('engine'))
        : undefined) ??
      (choices[0]?.profile?.chassis ? undefined : only(choices)),
  };
}
// Exact, unique model names only. A suggestion is never a fitment decision.
export function carHint(makes, input) {
  const words = normalizeTerm(input)
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632))
    .split(/[^\p{L}\p{N}]+/u);
  const years = words.filter(w => /^(19|20)\d{2}$/.test(w));
  if (years.length !== 1) return null;
  const has = name => name && (' ' + words.join(' ') + ' ').includes(' ' + normalizeTerm(name) + ' ');
  const named = makes.filter(m => has(m.make) || has(m.makeAr));
  const matches = (named.length ? named : makes).flatMap(m =>
    m.models
      .filter(x => [x.model, x.modelAr].some(n => n && n.length >= 3 && has(n) && n !== years[0]))
      .map(x => ({ make: m.make, model: x.model, year: years[0] })),
  );
  return matches.length === 1 ? matches[0] : null;
}
const LIMIT = 24;
/** Makes and models whose name has every word typed, in either language. Whole makes come first. */
export function findCars(makes, typed) {
  const words = normalizeTerm(typed).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const has = (...names) => {
    const all = normalizeTerm(names.join(' '));
    return words.every(w => all.includes(w));
  };
  const whole = makes.filter(m => has(m.make, m.makeAr)).map(make => ({ make }));
  const models = makes.flatMap(make =>
    make.models
      .filter(m => has(make.make, make.makeAr, m.model, m.modelAr) && !has(make.make, make.makeAr))
      .map(model => ({ make, model })),
  );
  return [...whole, ...models].slice(0, LIMIT);
}
