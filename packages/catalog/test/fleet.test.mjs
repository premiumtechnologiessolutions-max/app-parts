import test from 'node:test';
import assert from 'node:assert/strict';
import { profiles, fleetVariants } from '../fleet.mjs';
import { variants, carId } from '../variants.mjs';

test('fleet supplement keeps legacy identity and scopes additions to the evidence', () => {
  const rows = [...fleetVariants(2027)];
  const ids = new Set(rows.map(r => r.id));
  assert.equal(rows.length, ids.size);
  for (const row of variants(2027)) assert.ok(ids.has(row.id));
  assert.equal(rows.filter(r => r.model === 'Corolla' && r.model_year < 1990).length, 24);
  assert.equal(rows.find(r => r.id === carId('Toyota', 'Corolla', 1996)).profile.launched, 1995);
  assert.equal(rows.find(r => r.id === carId('BMW', '5 Series', 1988)).profile.hint, 'advert');
  assert.equal(
    rows.some(r => r.make === 'BMW' && r.model_year === 1987),
    false,
  );
  assert.ok([...fleetVariants(1976)].every(c => c.model_year <= 1976));
});
test('each documented type-year is selectable without treating unknown engines as confirmed', () => {
  const rows = [...fleetVariants(2027)];
  const unknown = new Set(rows.filter(c => !c.engine_code).map(c => c.id));
  assert.equal(new Set(profiles.map(r => r.chassis)).size, 18);
  for (const p of profiles) {
    const actual = rows.filter(r => r.profile?.chassis === p.chassis);
    const start = Number(p.start.slice(0, 4)),
      end = Number(p.end.slice(0, 4));
    assert.equal(actual.length, end - start + 1);
    assert.ok(
      actual.every(
        r =>
          r.engine_code === p.engine && r.model_year >= start && r.model_year <= end && r.source === p.source,
      ),
    );
    assert.equal(new URL(p.source).hostname, 'mercedes-benz-publicarchive.com');
    for (const r of actual) assert.ok(unknown.has(carId(r.make, r.model, r.model_year)));
  }
  assert.equal(profiles.filter(p => p.change?.month === '1978-08').length, 2);
});
