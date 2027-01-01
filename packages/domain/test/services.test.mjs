import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPerson, checkPlace, services } from '../src/services.mjs';
import { acts, lights, lightsSource } from '../src/warning-lights.mjs';
import { kinds } from '../src/taxonomy.mjs';

test('a place needs what it does, a name, where it is and a Lebanese number', () => {
  const good = {
    kinds: ['tow', 'tow', 'nonsense'],
    placeName: '  ونش   الحي ',
    governorate: 'bekaa',
    area: 'زحلة',
    phone: '70 123 456',
    comes: true,
  };
  assert.deepEqual(checkPlace(good), {
    value: {
      kinds: ['tow'],
      placeName: 'ونش الحي',
      governorate: 'bekaa',
      area: 'زحلة',
      phone: '+96170123456',
      comes: true,
      always: false,
    },
    errors: {},
  });
  assert.deepEqual(Object.keys(checkPlace({}).errors), [
    'kinds',
    'placeName',
    'governorate',
    'area',
    'phone',
  ]);
  assert.deepEqual(checkPerson({ kind: 'mechanic', personName: 'Abou Ali', phone: '03 123 456' }).errors, {});
  assert.deepEqual(Object.keys(checkPerson({}).errors), ['kind', 'personName', 'phone']);
});
test('every warning light says what to do in both languages and points to things that exist', () => {
  assert.equal(lightsSource.reviewedBy, null, 'a named mechanic has to read them before this changes');
  assert.ok(lightsSource.sources.length >= 2);
  for (const [k, l] of Object.entries(lights)) {
    assert.ok(acts.includes(l.act) && services[l.service] && (!l.kind || kinds[l.kind]), k);
    // Red never says it can wait.
    assert.equal(l.colour === 'red', l.act !== 'soon', k);
    for (const lang of ['ar', 'en']) assert.ok(l[lang].length === 3 && l[lang].every(s => s.length > 1), k);
  }
});

test('a personal contact requires a service code string', () => {
  for (const kind of [['tow'], 'constructor', null]) {
    const { errors } = checkPerson({ kind, personName: 'Test', phone: '70 123 456' });
    assert.deepEqual(errors, { kind: 'INVALID_SERVICE' });
  }
});
