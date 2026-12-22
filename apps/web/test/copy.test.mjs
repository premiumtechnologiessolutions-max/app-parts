import test from 'node:test';
import assert from 'node:assert/strict';
import { dictionaries } from '../public/js/i18n.js';
import { adminWords } from '../public/js/admin-words.js';
import { html, raw } from '../public/js/html.js';
import { existsSync } from 'node:fs';
import { faces } from '../public/js/vocabulary.js';
import { photos } from '../public/js/photos.js';
import { generations } from '../public/js/visuals.js';
import * as domain from '../../../packages/domain/src/taxonomy.mjs';
import { governorates } from '../../../packages/domain/src/contact.mjs';
const shape = o =>
  Object.entries(o)
    .map(([k, v]) =>
      typeof v === 'object' && !Array.isArray(v)
        ? [k, shape(v)]
        : [k, Array.isArray(v) ? v.length : typeof v],
    )
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
test('Arabic and English have the same strings', () => {
  for (const { ar, en } of [dictionaries, adminWords]) assert.deepEqual(shape(ar), shape(en));
});
test('client vocabulary matches the domain', () => {
  assert.deepEqual(Object.keys(faces), [...domain.zones]);
  for (const d of Object.values(dictionaries)) {
    assert.deepEqual(Object.keys(d.zone).sort(), [...domain.zones].sort());
    assert.deepEqual(Object.keys(d.gov).sort(), [...governorates].sort());
  }
});
const file = p => new URL('../public/img/' + p, import.meta.url);
test('every part kind has a photo, and every referenced car photo exists with spots inside it', () => {
  for (const k of Object.keys(domain.kinds)) assert.ok(existsSync(file(`parts/${k}.webp`)), k);
  for (const k of Object.values(faces)) assert.ok(existsSync(file(`parts/${k}.webp`)), k);
  const used = generations.map(g => g[4]);
  assert.ok(used.length > 20);
  for (const k of [...used, 'body-sedan', 'body-hatch', 'body-suv', 'body-pickup', 'body-van']) {
    assert.ok(photos[k] && existsSync(file(`cars/${k}.webp`)), k);
    for (const s of ['lamp', 'hood', 'front', 'rear'])
      for (const v of photos[k][s]) assert.ok(v > 0 && v < 100, k);
  }
});
test('templates escape everything except explicit markup', () => {
  assert.equal(
    String(html`<b title="${'"><script>'}">${'<i>'}</b>`),
    '<b title="&quot;&gt;&lt;script&gt;">&lt;i&gt;</b>',
  );
  assert.equal(String(html`${[raw('<i>'), null, false, 0]}`), '<i>0');
});
