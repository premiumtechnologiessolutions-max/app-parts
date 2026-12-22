const uniq = a => [...new Set(a)];
/** Reads the answers so far from the address, and never asks a question that has only one answer. */
export function carAnswers(makes, query) {
  const only = list => (list.length === 1 ? list[0] : undefined);
  const make = makes.find(m => m.make === query.get('make')) ?? only(makes);
  const model = make && (make.models.find(m => m.model === query.get('model')) ?? only(make.models));
  const years = model ? uniq(model.variants.map(v => v.year)) : [];
  const year = years.find(y => String(y) === query.get('year')) ?? only(years);
  const engines = year ? model.variants.filter(v => v.year === year) : [];
  const variant = engines.find(v => v.engine === query.get('engine')) ?? only(engines);
  return { make, model, years, year, engines, variant };
}
