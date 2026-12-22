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
  return { years, year, choices, car: choices.find(v => v.engine === query.get('engine')) ?? only(choices) };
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
