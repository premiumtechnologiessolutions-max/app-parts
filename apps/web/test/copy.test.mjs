import test from 'node:test';
import assert from 'node:assert/strict';
import { dictionaries } from '../public/js/i18n.js';
import { adminWords } from '../public/js/admin-words.js';
import { bookWords } from '../public/js/book-words.js';
import { serviceWords } from '../public/js/service-words.js';
import { signNames } from '../public/js/warning-icons.js';
import { rounds } from '../../../packages/domain/src/car-book.mjs';
import { lights } from '../../../packages/domain/src/warning-lights.mjs';
import { html, raw } from '../public/js/html.js';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { brand } from '../public/js/brand.js';
import { logo } from '../public/js/visuals.js';
import { faces } from '../public/js/vocabulary.js';
import { photos } from './legacy-photos.js';
import { generations } from '../../../packages/domain/src/car-photo.mjs';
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
  for (const { ar, en } of [dictionaries, adminWords, bookWords, serviceWords])
    assert.deepEqual(shape(ar), shape(en));
});
test('one name everywhere, and it never reads backwards in Arabic', () => {
  const pub = new URL('../public/', import.meta.url),
    text = p => readFileSync(new URL(p, pub), 'utf8');
  assert.ok(String(logo).includes(`>${brand}<`));
  assert.ok(text('index.html').includes(`<title>${brand}</title>`));
  assert.equal(JSON.parse(text('app.webmanifest')).name, brand);
  for (const f of [
    'index.html',
    'app.webmanifest',
    'shop.webmanifest',
    'sw.js',
    ...readdirSync(new URL('js/', pub), { recursive: true })
      .filter(f => /\.m?js$/.test(f))
      .map(f => 'js/' + f),
  ])
    for (const line of text(f).split('\n')) {
      assert.doesNotMatch(line.replaceAll('X-App-Parts', ''), /App Parts/, f);
      if (line.includes(brand) && /[\u0621-\u064a]/.test(line) && !f.endsWith('.html'))
        assert.ok(line.includes(`\u2066${brand}\u2069`), `${f}: ${line}`);
    }
});
test('punctuation belongs to the language: no Arabic comma is written into markup', () => {
  const js = new URL('../public/js/', import.meta.url);
  for (const f of readdirSync(js, { recursive: true }))
    if (
      f.endsWith('.js') &&
      !f.startsWith('locales/') &&
      !f.startsWith('locales\\') &&
      !f.endsWith('-words.js')
    )
      for (const line of readFileSync(new URL(f, js), 'utf8').split('\n'))
        assert.ok(
          !line.replace(/\/[/*].*|^\s*\*.*/, '').includes('،') || /replace\(/.test(line),
          `${f}: ${line}`,
        );
});
test('client vocabulary matches the domain', () => {
  assert.deepEqual([...signNames].sort(), Object.keys(lights).sort());
  for (const d of Object.values(bookWords))
    assert.deepEqual(
      Object.keys(d.check).sort(),
      [...new Set(Object.values(rounds).flatMap(Object.keys))].sort(),
    );
  assert.deepEqual(Object.keys(faces), [...domain.zones]);
  for (const d of Object.values(dictionaries)) {
    assert.deepEqual(Object.keys(d.zone).sort(), [...domain.zones].sort());
    assert.deepEqual(Object.keys(d.gov).sort(), [...governorates].sort());
  }
});
const file = p => new URL('../public/img/' + p, import.meta.url);
test('every part kind has a photo, and every referenced car photo exists with spots inside it', () => {
  for (const k of Object.keys(domain.kinds)) {
    assert.ok(existsSync(file(`parts/${k}.webp`)), k);
    assert.ok(existsSync(file(`part-thumbs/${k}.webp`)), k);
  }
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
