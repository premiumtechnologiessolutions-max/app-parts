import test from 'node:test';
import assert from 'node:assert/strict';
import { matchKinds } from '../../domain/src/taxonomy.mjs';
import { bodies, carId, catalog, firstYear, variants } from '../variants.mjs';

const models = catalog.makes.flatMap(m => m.models.map(x => ({ make: m.make, ...x })));

test('every car names its source, and every source says what it is and when it was read', () => {
  for (const s of Object.values(catalog.sources)) {
    assert.ok(s.title && s.says);
    assert.match(s.url, /^https:\/\//);
    assert.match(s.retrieved, /^\d{4}-\d\d-\d\d$/);
  }
  for (const m of models) {
    const name = `${m.make} ${m.model}`;
    assert.match(m.wikidata, /^Q\d+$/, name);
    for (const s of [m.seen ?? []].flat()) assert.ok(catalog.sources[s], `${name}: ${s}`);
    // A narrower span of years is a claim, so it needs a source of its own.
    if (m.from || m.to) assert.ok(catalog.sources[m.years] && m.article, `${name}: years without a source`);
    if (m.from && m.to) assert.ok(m.from <= m.to, name);
    if (m.from) assert.ok(m.from > firstYear && m.from <= 2026, name);
  }
});
test('names are complete, unique and typed like names', () => {
  assert.equal(new Set(catalog.makes.map(m => m.make)).size, catalog.makes.length);
  assert.equal(new Set(models.map(m => `${m.make}|${m.model}`.toLowerCase())).size, models.length);
  for (const m of catalog.makes) assert.match(m.ar, /\p{Script=Arabic}/u, m.make);
  for (const m of models) {
    assert.ok(bodies.includes(m.body), m.model);
    assert.equal(m.model, m.model.trim());
    if (m.ar) assert.match(m.ar, /\p{Script=Arabic}/u, m.model);
  }
});
test('a car keeps its id for ever, and no two share one', () => {
  assert.equal(carId('Toyota', 'Corolla', 1990), 'a69d2ac5-556f-8b0d-82aa-a720a55ac5af');
  const all = [...variants(2027)];
  assert.equal(new Set(all.map(v => v.id)).size, all.length);
  assert.ok(all.every(v => v.model_year >= firstYear && v.model_year <= 2027));
});
test('sourced years narrow the list with a year to spare, and the rest stay open to the driver', () => {
  const model = more => ({ model: 'M', body: 'suv', wikidata: 'Q1', ...more });
  const years = m =>
    [...variants(2027, { makes: [{ make: 'T', ar: 'ت', models: [m] }] })].map(v => v.model_year);
  assert.deepEqual(years(model({ from: 2003, to: 2005 })), [2003, 2004, 2005, 2006]);
  assert.deepEqual([years(model({ from: 1971 }))[0], years(model({})).at(-1)], [firstYear, 2027]);
});

test('no car is mistaken for a part that its name sounds like', () => {
  // These two are part names as well, letter for letter: a spark plug and a brake caliper.
  const both = ['Spark', 'كاليبر'];
  for (const { make, ar, models: list } of catalog.makes)
    for (const name of [make, ar, ...list.flatMap(m => [m.model, m.ar ?? m.model])])
      if (!both.includes(name))
        assert.deepEqual(matchKinds(name), [], `${name}: add its word to notParts in taxonomy.mjs`);
});
