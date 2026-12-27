import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readTokens, renderTokens, target } from '../../../scripts/build-tokens.mjs';
import { shared } from '../../../scripts/share-domain.mjs';
import { partCheck, question } from '../public/js/part-check.js';
import { dictionaries } from '../public/js/i18n.js';
import { logo } from '../public/js/visuals.js';
import { guideSource } from '../../../packages/domain/src/guide.mjs';
import { carAnswers, yearAnswers, findCars } from '../public/js/car-answers.js';
import {
  partCard,
  partGroups,
  fitBand,
  fixList,
  skeleton,
  outlines,
  proofPanel,
  proofTag,
  broken,
  trip,
  priceLines,
  reach,
  currentStep,
  partNo,
  guideCard,
  kindTiles,
} from '../public/js/components.js';
import {
  deskOrder,
  groupCars,
  offerState,
  typedPrice,
  yearSpans,
  keepCars,
} from '../public/js/supplier-components.js';

const css = new URL('../public/css/', import.meta.url);
const sheets = readdirSync(css)
  .filter(f => f !== 'tokens.css')
  .map(f => [f, readFileSync(new URL(f, css), 'utf8').replace(/url\("data:.*?"\)/gs, '')]);

test('the logo on the empty page is the one the app draws', () =>
  assert.ok(readFileSync(new URL('../public/index.html', import.meta.url), 'utf8').includes(String(logo))));
test('tokens.css is generated from tokens.json', () =>
  assert.equal(readFileSync(target, 'utf8'), renderTokens(readTokens())));

test('the browser uses the same form rules as the server', () => {
  for (const [from, to] of shared)
    assert.equal(readFileSync(to, 'utf8'), readFileSync(from, 'utf8'), `${to.pathname}: run npm run share`);
});
const catalogue = [
  { make: 'Alfa', makeAr: 'ألفا', models: [{ model: 'X', modelAr: 'إكس' }] },
  {
    make: 'Toyota',
    makeAr: 'تويوتا',
    models: [
      { model: 'Corolla', modelAr: 'كورولا' },
      { model: 'Corolla Cross', modelAr: 'كورولا كروس' },
    ],
  },
];
test('the car wizard skips questions with one answer and survives a bad address', () => {
  const at = q => carAnswers(catalogue, new URLSearchParams(q));
  assert.equal(at('').make, undefined);
  assert.equal(at('make=Alfa').model.model, 'X');
  assert.equal(at('make=Toyota').model, undefined);
  assert.equal(at('make=Toyota&model=Corolla').model.model, 'Corolla');
  assert.equal(at('make=Nope&model=Corolla').make, undefined);
  const cars = [
    { id: 'a', year: 2012, engine: '' },
    { id: 'b', year: 2010, engine: '1.4' },
    { id: 'c', year: 2010, engine: '1.6' },
  ];
  const year = q => yearAnswers(cars, new URLSearchParams(q));
  assert.deepEqual(year('').years, [2012, 2010]);
  assert.equal(year('').car, undefined);
  assert.equal(year('year=2012').car.id, 'a');
  assert.equal(year('year=2010').car, undefined);
  assert.equal(year('year=2010&engine=1.6').car.id, 'c');
  assert.equal(year('year=1900').year, undefined);
});
test('typing part of a name in either language finds the make, or goes straight to the model', () => {
  const find = q => findCars(catalogue, q).map(h => [h.make.make, h.model?.model]);
  assert.deepEqual(find(' '), []);
  assert.deepEqual(find('toy'), [['Toyota', undefined]]);
  assert.deepEqual(find('كورولا'), [
    ['Toyota', 'Corolla'],
    ['Toyota', 'Corolla Cross'],
  ]);
  assert.deepEqual(find('الفا اكس'), [['Alfa', 'X']]);
  assert.deepEqual(find('toyota cross'), [['Toyota', 'Corolla Cross']]);
  assert.deepEqual(find('zzz'), []);
});
test('a card shows the lowest price of each condition, new first', () => {
  const card = String(
    partCard({ ...part('a', 'x'), offers: 3, prices: { used: '1300', new: '2950' } }, 'used'),
  );
  assert.deepEqual(card.match(/\$[\d.]+/g), ['$29.50', '$13']);
  assert.match(card, /href="\/parts\/a\?condition=used"/);
});

test('stylesheets take colour, type, radius, gaps and timing from the tokens', () => {
  const raw = {
    colour: /#[0-9a-f]{3,8}\b/gi,
    'font size': /font-size:\s*[\d.]+px/g,
    'font weight': /font-weight:\s*\d+;/g,
    radius: /border-radius:\s*\d+px/g,
    gap: /\bgap:[^;]*\b([4-9]|\d{2,})px/g,
    timing: /transition:[^;]*\d+m?s/g,
  };
  for (const [name, body] of sheets)
    for (const [what, pattern] of Object.entries(raw))
      assert.deepEqual(body.match(pattern) ?? [], [], `${name}: raw ${what}`);
});

test('every token a stylesheet asks for exists', () => {
  const known = new Set([...readFileSync(target, 'utf8').matchAll(/(--[\w-]+):/g)].map(m => m[1]));
  for (const [name, body] of sheets) {
    const local = new Set([...body.matchAll(/(--[\w-]+):/g)].map(m => m[1]));
    for (const [, used] of body.matchAll(/var\((--[\w-]+)/g))
      assert.ok(known.has(used) || local.has(used) || ['--gut', '--nav'].includes(used), `${name}: ${used}`);
  }
});

const part = (id, kind) => ({
  id,
  kind,
  name: { ar: kind, en: kind },
  manufacturer: 'M',
  description: 'd',
  partNumber: id,
  fit: 'unknown',
  offers: 0,
});
test('parts are grouped by kind without losing or reordering any', () => {
  const out = partGroups([part('a', 'x'), part('b', 'y'), part('c', 'x')])
    .map(String)
    .join('');
  assert.deepEqual(
    [...out.matchAll(/href="\/parts\/(\w)"/g)].map(m => m[1]),
    ['a', 'c', 'b'],
  );
  assert.equal(out.match(/<h2>/g).length, 2);
});
test('only reviewed evidence turns the fit band green', () => {
  const car = { make: 'A', model: 'B', year: 2016, body: 'sedan' };
  assert.match(String(fitBand(car, 'verified')), /fitband verified/);
  for (const fit of ['claimed', 'unknown', 'incompatible'])
    assert.doesNotMatch(String(fitBand(car, fit)), /verified|icon-check/);
  assert.match(String(fitBand(null, null)), /href="\/garage\/add"/);
});
test('the fix list names every field and points at it', () => {
  const out = String(
    fixList([
      ['phone', 'P'],
      ['address', 'A'],
    ]),
  );
  assert.deepEqual(
    [...out.matchAll(/data-focus="(\w+)"/g)].map(m => m[1]),
    ['phone', 'address'],
  );
  assert.match(String(skeleton('form')), /role="status"/);
});
test('the total names the delivery fee as missing, free or included', () => {
  const total = (...a) => String(priceLines(...a)).match(/\$[\d.]+/g);
  assert.deepEqual(total('3200'), ['$32', '$32']);
  assert.deepEqual(total('3200', '350'), ['$32', '$3.50', '$35.50']);
  assert.deepEqual(total('3200', '0'), ['$32', '$32']);
  assert.deepEqual([null, '0', '1050', '120000'].map(typedPrice), ['', '0', '10.50', '1200']);
});
test('proving a number says the order goes on, and never asks for a code on a landline', () => {
  const at = (state, more) => String(proofPanel(state, { phone: '+96170123456', ...more }));
  assert.match(at('ask'), /70\u00a0123\u00a0456.*data-send.*data-change/s);
  assert.match(at('sent', { again: 45 }), /one-time-code.*data-send disabled.*0:45/s);
  assert.doesNotMatch(at('sent', { again: 0 }), /data-send disabled/);
  assert.match(at('sent', { shown: '123456' }), /123456/);
  assert.doesNotMatch(at('landline', { phone: '+9611234567' }), /data-send/);
  // One filled red button on a screen that already has a more important one.
  assert.match(at('ask', { second: true }), /btn wide plain/);
  assert.equal(String(proofTag(null)), '');
  assert.doesNotMatch(String(proofTag(true)), /icon-check|verified/);
});
test('an error says what happened, and only a retry can fix what is not missing', () => {
  assert.match(String(broken({ code: 'OFFLINE' })), /data-retry/);
  assert.doesNotMatch(
    String(broken({ code: 'OFFLINE' })),
    /<img/,
    'a photograph cannot load without a connection',
  );
  assert.match(String(broken(new TypeError('x'))), /data-retry/);
  assert.doesNotMatch(String(broken({ code: 'NOT_FOUND', status: 404 })), /data-retry/);
  for (const shape of outlines) assert.match(String(skeleton(shape)), /class="bone/);
});
test('the line of an order runs only over the steps that are news', () => {
  const news = from => String(trip({ events: [{ step: 'shipped' }] }, from)).match(/\bnew\b/g)?.length ?? 0;
  assert.deepEqual([undefined, 2, 1, 0].map(news), [0, 0, 1, 2]);
});
test('WhatsApp is offered only for mobile numbers', () => {
  assert.match(String(reach('+96170123456')), /wa\.me\/96170123456/);
  assert.match(String(reach('+9613123456')), /wa\.me/);
  for (const landline of ['+9611234567', '+9617123456'])
    assert.doesNotMatch(String(reach(landline)), /wa\.me/);
});
test('each open order offers its one next step, and nothing is shipped before the customer agrees', () => {
  const card = (step, agreed) => {
    const o = {
      ...part('a', 'x'),
      quantity: 1,
      condition: 'new',
      createdAt: '2026-01-02T10:00:00Z',
      fullName: '<b>',
      governorate: 'bekaa',
      phone: '+96170123456',
      phoneProved: null,
      totalMinor: '1000',
      deliveryMinor: step === 'placed' ? null : '0',
      dueMinor: '1000',
      agreed,
      events: [{ step }],
    };
    return [currentStep(o), String(deskOrder(o))];
  };
  for (const [step, agreed, now, next] of [
    ['placed', false, 'placed', 'data-fee'],
    ['confirmed', false, 'confirmed', 'data-fee'],
    ['confirmed', true, 'agreed', 'data-step="shipped"'],
    ['shipped', true, 'shipped', 'data-step="delivered"'],
  ]) {
    const [is, markup] = card(step, agreed);
    assert.equal(is, now);
    for (const x of ['data-fee', 'data-step="shipped"', 'data-step="delivered"'])
      assert.equal(markup.includes(x), x === next, `${now}: ${x}`);
    assert.ok(!markup.includes('<b>'));
  }
});
test('cars a supplier chose are grouped by model, and stock held for orders is not for sale', () => {
  const car = (id, year, model = 'Corolla') => ({ id, make: 'Toyota', model, year });
  const groups = groupCars(catalogue, [
    car('1', 2010),
    car('2', 2008),
    car('3', 2009),
    car('4', 2012, 'Gone'),
  ]);
  const first = groups.find(g => g.ids.includes('1')),
    second = groups.find(g => g.ids.includes('4'));
  assert.deepEqual([first.years, first.ids], ['2008–2010', ['1', '2', '3']]);
  assert.match(second.name, /Gone/); // a model that left the catalogue is still named
  assert.equal(yearSpans([2016, 2014, 2015, 2019, 2019]), '2014–2016, 2019');
  assert.deepEqual(JSON.parse(keepCars([{ ...car('1', 2010), body: 'sedan' }])), [car('1', 2010)]);
  assert.equal(offerState({ status: 'active', onHand: 2, reserved: 2 }), 'soldOut');
  assert.equal(offerState({ status: 'active', onHand: 2, reserved: 1 }), 'onSale');
  assert.equal(offerState({ status: 'paused', onHand: 2, reserved: 0 }), 'paused');
});
test('a missing number is said, a kind that nobody sells says so, and the guide names who stands behind it', () => {
  assert.match(String(partNo({ partNumber: 'A-1' })), /class="ltr">A-1/);
  assert.equal(String(partNo({ partNumber: null })), dictionaries.ar.noNumber);
  const tiles = String(kindTiles(['radiator', 'thermostat'], { radiator: '9200' }));
  assert.match(tiles, /kind=radiator.*\$92.*kind=thermostat/s);
  assert.equal(tiles.split(dictionaries.ar.noOffers).length, 2);
  assert.ok(String(guideCard('radiator')).includes(dictionaries.ar.guide.source(guideSource.reviewedBy)));
});

test('a fit question shares only selected vehicle and part descriptors', () => {
  const car = {
    make: 'Make',
    model: 'Model',
    year: 2017,
    engine: '1.6',
    nickname: 'PRIVATE',
    id: 'PRIVATE',
    plate: 'PRIVATE',
  };
  const p = {
    ...part('TEST-21', 'brake_pads'),
    references: [
      { kind: 'oem', value: '<script>', publisher: '<b>', revision: '1', reviewedAt: '2026-10-01' },
    ],
  };
  const text = question(p, car, 'used');
  assert.match(text, /Make Model/);
  assert.match(text, /1\.6/);
  assert.match(text, /2017/);
  assert.match(text, /TEST-21/);
  assert.doesNotMatch(text, /PRIVATE/);
  const out = String(partCheck(p, car, { condition: 'new', fit: 'unknown' }));
  assert.match(out, /data-fit-message/);
  // Check the exact text node in its actual wrapper, including mixed case and attributes.
  for (const [value, escaped] of [
    ['<script>', '&lt;script&gt;'],
    ['<SCRIPT>', '&lt;SCRIPT&gt;'],
    ['<ScRiPt data-label="A&B">', '&lt;ScRiPt data-label=&quot;A&amp;B&quot;&gt;'],
  ]) {
    const item = { ...p, references: [{ ...p.references[0], value }] };
    const rendered = String(partCheck(item, car, { condition: 'new', fit: 'unknown' }));
    assert.ok(rendered.includes(`<bdi dir="ltr">${escaped}</bdi>`));
    assert.ok(rendered.includes('&lt;b&gt;'));
    assert.equal(rendered.includes(value), false);
  }
  assert.doesNotMatch(String(partCheck(p, car, { fit: 'incompatible' })), /data-fit-message/);
  assert.doesNotMatch(String(partCheck(p, null, { condition: 'new' })), /data-fit-message/);
});
