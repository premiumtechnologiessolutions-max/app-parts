import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLebanesePhone as phone } from '../src/phone.mjs';
import { kinds, zones, symptoms, matchKinds, kindsInZone } from '../src/taxonomy.mjs';
test('Lebanese phones normalise to E.164', () => {
  for (const [input, want] of [
    ['03 123 456', '+9613123456'],
    ['+961 70 123 456', '+96170123456'],
    ['0096171123456', '+96171123456'],
    ['٧٦١٢٣٤٥٦', '+96176123456'],
    ['01/345678', '+9611345678'],
  ])
    assert.equal(phone(input), want, input);
});
test('foreign, short and noisy phones are rejected', () => {
  for (const x of ['', '12345', '+33612345678', '70 123 45', 'call me 70123456', null, '7'.repeat(40)])
    assert.equal(phone(x), null);
});
test('every kind and symptom maps to a zone and every zone is stocked', () => {
  for (const k of Object.values(kinds)) assert.ok(zones.includes(k.zone));
  for (const s of symptoms) assert.ok(zones.includes(s.zone));
  for (const z of zones) assert.ok(kindsInZone(z).length, z);
});
test('search understands dialect, French, English and spelling variants', () => {
  assert.deepEqual(matchKinds('بريكات'), ['brake_pads', 'brake_disc']);
  assert.deepEqual(matchKinds('brake disc'), ['brake_disc']);
  assert.deepEqual(matchKinds('بطارية'), ['battery']);
  assert.deepEqual(matchKinds('البطاريه'), ['battery']);
  assert.deepEqual(matchKinds('amortisseur'), ['shock_absorber']);
  assert.deepEqual(matchKinds('إشكمان'), ['muffler']);
  assert.deepEqual(matchKinds('zzz'), []);
});
