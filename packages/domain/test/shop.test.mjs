import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLebanesePhone as phone } from '../src/phone.mjs';
import { checkContact } from '../src/contact.mjs';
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
  for (const w of ['فرامات', 'كوليات', 'فحمات']) assert.ok(matchKinds(w).includes('brake_pads'), w);
  assert.deepEqual(matchKinds('بواجي'), ['spark_plug']);
});
test('the delivery form reports every problem at once and cleans what is right', () => {
  assert.deepEqual(Object.keys(checkContact({}).errors), ['fullName', 'phone', 'governorate', 'address']);
  const ok = checkContact({
    fullName: ' رنا ',
    phone: '٧٠ ١٢٣ ٤٥٦',
    governorate: 'bekaa',
    address: 'زحلة، حوش الأمرا',
    note: ' ',
  });
  assert.deepEqual(ok, {
    value: {
      fullName: 'رنا',
      phone: '+96170123456',
      governorate: 'bekaa',
      address: 'زحلة، حوش الأمرا',
      note: null,
    },
    errors: {},
  });
  assert.deepEqual(checkContact({ ...ok.value, note: 'x'.repeat(501) }).errors, { note: 'INVALID_NOTE' });
});
