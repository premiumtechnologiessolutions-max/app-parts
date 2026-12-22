import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLebanesePhone as phone, isMobile, spokenPhone, readCode } from '../src/phone.mjs';
import { checkContact } from '../src/contact.mjs';
import { kinds, zones, symptoms, matchKinds, kindsInZone, normalizeTerm } from '../src/taxonomy.mjs';
import { guide, guideSource } from '../src/guide.mjs';
import { engines } from '../src/engine.mjs';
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
test('only a mobile can receive a code, and a number is shown the way people say it', () => {
  for (const [input, mobile, said] of [
    ['3123456', true, '03 123 456'],
    ['81123456', true, '81 123 456'],
    ['01345678', false, '01 345 678'],
    ['07123456', false, '07 123 456'], // the south, one digit short of a 71 mobile
  ]) {
    assert.equal(isMobile(phone(input)), mobile, input);
    assert.equal(spokenPhone(phone(input)), said.replaceAll(' ', '\u00a0'));
    assert.equal(phone(spokenPhone(phone(input))), phone(input), 'what is shown can be pasted back');
  }
});
test('a code is six digits, typed or pasted in either script', () => {
  for (const x of ['012345', '012 345', ' 012-345 ', '٠١٢٣٤٥']) assert.equal(readCode(x), '012345');
  for (const x of ['', '12345', '1234567', '12345a', 123456, null, ' '.repeat(30)])
    assert.equal(readCode(x), null);
});
test('every kind and symptom maps to a zone and every zone is stocked', () => {
  for (const k of Object.values(kinds)) assert.ok(zones.includes(k.zone));
  for (const s of symptoms) assert.ok(zones.includes(s.zone));
  for (const z of zones) assert.ok(kindsInZone(z).length, z);
});
test('search understands dialect, French, English and spelling variants', () => {
  // A word for a section means all of it; a part's own name means that part and nothing near it.
  assert.deepEqual(matchKinds('بريكات'), kindsInZone('brakes'));
  assert.deepEqual(matchKinds('مكيف'), kindsInZone('ac'));
  assert.deepEqual(matchKinds('ردياتير'), ['radiator']);
  assert.deepEqual(matchKinds('فلتر زيت'), ['oil_filter']);
  assert.ok(matchKinds('حساس').length > 1);
  assert.deepEqual(matchKinds('brake disc'), ['brake_disc']);
  assert.deepEqual(matchKinds('بطارية'), ['battery']);
  assert.deepEqual(matchKinds('البطاريه'), ['battery']);
  assert.deepEqual(matchKinds('amortisseur'), ['shock_absorber']);
  assert.deepEqual(matchKinds('إشكمان'), ['muffler']);
  assert.deepEqual(matchKinds('zzz'), []);
  for (const w of ['فرامات', 'كوليات', 'فحمات']) assert.ok(matchKinds(w).includes('brake_pads'), w);
  assert.deepEqual(matchKinds('بواجي'), ['spark_plug']);
});
test('every kind finds itself by either name, and no two kinds share one', () => {
  const names = new Map();
  for (const [kind, k] of Object.entries(kinds))
    for (const name of [k.ar, k.en]) {
      assert.ok(matchKinds(name).includes(kind), name);
      const key = normalizeTerm(name);
      assert.ok(!names.has(key), `${name}: ${kind} and ${names.get(key)}`);
      names.set(key, kind);
    }
});
test('every kind is explained in both languages, and nobody is named as reviewer before they reviewed', () => {
  assert.deepEqual(Object.keys(guide), Object.keys(kinds));
  for (const [kind, g] of Object.entries(guide))
    for (const part of ['does', 'check', 'match']) {
      assert.match(g[part].ar, /\p{Script=Arabic}/u, `${kind} ${part}`);
      assert.match(g[part].en, /^[A-Z]/, `${kind} ${part}`);
    }
  assert.match(guideSource.writtenOn, /^\d{4}-\d\d-\d\d$/);
  assert.equal(guideSource.reviewedBy, null);
});
test('engine sizes are what the database accepts', () => {
  for (const e of engines) assert.match(e, /^([0-9]\.[0-9]|electric)$/);
  assert.equal(new Set(engines).size, engines.length);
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
