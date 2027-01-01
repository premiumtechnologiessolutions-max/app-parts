import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { models } from '../public/js/model-images.js';
import { credits } from '../public/js/photo-credits.js';
import { market, markets } from '../public/js/domain/market.mjs';
import { markKey } from '../public/js/visuals.js';
const read = p => readFileSync(new URL(p, import.meta.url));
test('each selectable model has a local photograph, attribution and make badge', () => {
  const { makes } = JSON.parse(read('../../../packages/catalog/cars.json'));
  for (const { make, models: cars } of makes) {
    assert.equal(read('../public/img/makes/' + markKey(make) + '.png').toString('hex', 0, 4), '89504e47');
    for (const { model } of cars) {
      const name = make + '|' + model,
        id = models[name];
      assert.ok(id, name);
      const [, page, lic, link, author] = credits[id];
      assert.match(page, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      assert.ok(author && lic && link, name);
      assert.equal(read('../public/img/models/' + id + '.jpg').toString('hex', 0, 3), 'ffd8ff', name);
    }
  }
});
test('only the Lebanese market is enabled and each insurer has a local mark', () => {
  assert.deepEqual(
    markets.filter(m => m.active).map(m => m.code),
    ['LB'],
  );
  assert.equal(market.brand, '961 Auto Parts');
  for (const k of market.insurers)
    assert.ok(
      read('../public/img/insurance/' + k + (['adir', 'fidelity'].includes(k) ? '.svg' : '.png')).length,
    );
});
