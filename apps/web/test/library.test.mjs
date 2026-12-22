import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readTokens, renderTokens, target } from '../../../scripts/build-tokens.mjs';
import { shared } from '../../../scripts/share-domain.mjs';
import { carAnswers } from '../public/js/car-answers.js';
import { partCard, partGroups, fitBand, fixList, skeleton } from '../public/js/components.js';

const css = new URL('../public/css/', import.meta.url);
const sheets = readdirSync(css)
  .filter(f => f !== 'tokens.css')
  .map(f => [f, readFileSync(new URL(f, css), 'utf8').replace(/url\("data:.*?"\)/gs, '')]);

test('tokens.css is generated from tokens.json', () =>
  assert.equal(readFileSync(target, 'utf8'), renderTokens(readTokens())));

test('the browser uses the same form rules as the server', () => {
  for (const [from, to] of shared)
    assert.equal(readFileSync(to, 'utf8'), readFileSync(from, 'utf8'), `${to.pathname}: run npm run share`);
});
test('the car wizard skips questions with one answer and survives a bad address', () => {
  const makes = [
    {
      make: 'A',
      models: [{ model: 'X', variants: [{ year: 2016, engine: '1.6' }] }],
    },
    {
      make: 'B',
      models: [
        {
          model: 'Y',
          variants: [
            { year: 2010, engine: '1.4' },
            { year: 2010, engine: '1.6' },
            { year: 2012, engine: '1.6' },
          ],
        },
      ],
    },
  ];
  const at = q => carAnswers(makes, new URLSearchParams(q));
  assert.equal(at('').make, undefined);
  assert.equal(at('make=A').variant.engine, '1.6');
  assert.equal(at('make=B').model.model, 'Y');
  assert.equal(at('make=B').year, undefined);
  assert.equal(at('make=B&model=Y&year=2012').variant.engine, '1.6');
  assert.equal(at('make=B&model=Y&year=2010').variant, undefined);
  assert.equal(at('make=B&model=Y&year=2010&engine=1.4').variant.engine, '1.4');
  assert.equal(at('make=Nope&year=1').make, undefined);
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
  for (const fit of ['unknown', 'incompatible'])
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
