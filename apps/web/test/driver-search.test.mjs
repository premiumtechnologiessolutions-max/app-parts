// Adapted from the multilingual search corpus on the garage-first branch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { carHint } from '../public/js/car-answers.js';
import {
  suggest,
  matchKinds,
  searchSide,
  searchIntent,
  symptoms,
  kindsInZone,
} from '../public/js/domain/taxonomy.mjs';
import { catalogue } from '../public/js/views/catalogue.js';
import { api } from '../public/js/api.js';
import { store } from '../public/js/store.js';
import { dictionaries } from '../public/js/i18n.js';
const makes = [{ make: 'Toyota', makeAr: 'تويوتا', models: [{ model: 'Corolla', modelAr: 'كورولا' }] }];
test('an unmatched vehicle year cannot inherit an unrelated saved car’s fit labels', async t => {
  t.mock.method(api, 'vehicles', async () => makes);
  t.mock.method(api, 'parts', async () => assert.fail('inventory lookup before confirming the car'));
  t.mock.getter(store, 'car', () => ({ make: 'Honda', model: 'Civic', year: 2015 }));
  for (const q of ['Mercedes C300 2017 brake pads', 'كوليات كورولا 2016']) {
    const page = await catalogue({ query: new URLSearchParams({ q }) });
    assert.match(page.body.s, /class="search-car"/);
    assert.match(page.body.s, /Honda Civic 2015/);
    assert.doesNotMatch(page.body.s, /partcard|fitband/);
  }
});
test('only suggest a unique exact model with a single year', () => {
  for (const q of ['كوليات كورولا ٢٠١٦', 'Corolla 2016 brake pads', 'كوليات كورولا 2016'])
    assert.deepEqual(carHint(makes, q), { make: 'Toyota', model: 'Corolla', year: '2016' });
  for (const q of ['Corolla', 'Corolla 2016 2017', 'CorollaX 2016', '2016'])
    assert.equal(carHint(makes, q), null);
  assert.equal(carHint([...makes, ...makes], 'Corolla 2016'), null);
});
test('suggestion and submitted part agree across Lebanese search languages', () => {
  for (const [q, kind] of Object.entries({
    'plaquettes de frein': 'brake_pads',
    'disque de frein': 'brake_disc',
    'كوليات كورولا 2016': 'brake_pads',
    'مراية يمين': 'side_mirror',
    'Corolla 2016 brake pads': 'brake_pads',
    kolyet: 'brake_pads',
    'زيت بريك': 'brake_fluid',
    'Mercedes C300 2017 brake pads': 'brake_pads',
    'filtre à huile': 'oil_filter',
    'filtre a huile': 'oil_filter',
    'filtre à air': 'air_filter',
    'زيت محرك': 'engine_oil',
    batariye: 'battery',
  })) {
    assert.deepEqual(matchKinds(q), [kind], q);
    assert.equal(suggest(q)[0]?.kind, kind, q);
  }
});

test('the engine and the two sides of the car have distinct search meanings', () => {
  assert.deepEqual(matchKinds('moteur'), kindsInZone('engine'));
  assert.deepEqual(suggest('moteur')[0], { zone: 'engine' });
  for (const [q, side, kind] of [
    ['بدي ضو قدام شمال', 'left', 'headlamp'],
    ['ضو ورا شمال', 'left', 'tail_lamp'],
    ['bade phare yamin', 'right', 'headlamp'],
    ['rétroviseur droit', 'right', 'side_mirror'],
    ['retroviseur gauche', 'left', 'side_mirror'],
    ['feu arrière droit', 'right', 'tail_lamp'],
    ['rear left light', 'left', 'tail_lamp'],
    ['مراية عاليمين', 'right', 'side_mirror'],
  ]) {
    assert.equal(searchSide(q), side, q);
    assert.deepEqual(matchKinds(q), [kind], q);
    assert.equal(suggest(q)[0]?.kind, kind, q);
  }
  for (const q of ['مراية يمين شمال', 'left and right', 'brake pads']) assert.equal(searchSide(q), '');
});

test('symptom reports take priority over part sales and completion', () => {
  for (const [intent, phrases] of Object.entries({
    'oil-change': ['بدّي غيّر زيت السيارة', 'oil change', 'vidange'],
    'no-start': [
      'siyarte ma 3am tedour',
      'السيارة ما عم تدور',
      'my car won’t start',
      'voiture ne démarre pas',
    ],
    critical: [
      'السيارة عم ترجّ',
      'في صوت لما بكبس فرام',
      'my car shakes when I brake',
      'steering is heavy',
      'my car is overheating',
      'brake pads grinding',
      'bruit de frein',
    ],
    inspection: ['السيارة عم تطلع صوت غريب', 'my air conditioning stopped cooling'],
    hazard: [
      'ريحة بنزين',
      'smell gas',
      'brake pads smoking',
      'fuite de carburant diesel',
      'دخان من الموتور',
      'oil change and fuel leak',
    ],
    warning: ['a warning light appeared', 'لمبة ضويت عالتابلو', 'voyant moteur'],
  }))
    for (const q of phrases) {
      assert.equal(searchIntent(q), intent, q);
      assert.deepEqual(matchKinds(q), [], q);
      assert.deepEqual(suggest(q), [], q);
    }
  for (const q of ['04465-02220', 'لمبة', 'غيار زيت جير', 'engine oil', 'brake fluid', 'حساس حرارة'])
    assert.equal(searchIntent(q), null, q);
});

test('every home shortcut offers local help in both languages without requesting product listings', async t => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('unnecessary network lookup'));
  for (const lang of ['ar', 'en']) {
    const locale = t.mock.getter(store, 'lang', () => lang);
    try {
      for (const q of [...symptoms.map(s => s[lang]), 'fuel leak', 'warning light']) {
        const intent = searchIntent(q);
        assert.ok(intent, q);
        const query = new URLSearchParams({ q, kind: 'brake_pads' });
        const page = await catalogue({ query });
        assert.equal(page.title, dictionaries[lang].searchHelp[intent][0], q);
        const screen = page.body.s;
        assert.ok(screen.includes(dictionaries[lang].searchHelp[intent][1]), q);
        if (intent === 'oil-change') {
          assert.match(screen, /href="\/services\?kind=oil"/);
          assert.match(screen, /href="\/parts\?kind=engine_oil"/);
        } else {
          assert.match(screen, /href="\/roadside"/);
          assert.doesNotMatch(screen, /href="\/parts/);
        }
      }
    } finally {
      locale.mock.restore();
    }
  }
});
