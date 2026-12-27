import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createPageHeads } from '../src/page-heads.mjs';
import { ServiceError } from '../src/service-error.mjs';
import { kinds } from '../../../packages/domain/src/taxonomy.mjs';
import { generations } from '../../../packages/domain/src/car-photo.mjs';

const origin = 'https://961autoparts.example',
  id = '00000000-0000-4000-8000-000000000001',
  missing = async () => {
    throw new ServiceError('NOT_FOUND', 404);
  };
const part = {
  id,
  kind: 'brake_pads',
  name: { ar: 'كوليهات بريك', en: 'Brake pads' },
  manufacturer: 'A "B" <C>',
  description: 'طقم أمامي | Front set',
  partNumber: 'X-1',
  offers: [
    { unitMinor: '3250', currency: 'USD' },
    { unitMinor: '4000', currency: 'USD' },
  ],
};
const heads = (shop = {}, book = {}) =>
  createPageHeads({
    shop: { part: async () => part, onSale: async () => [id], ...shop },
    book: { shared: missing, ...book },
  });
const at = (path, h = heads()) => h.describe(new URL(path, origin), origin);

test('a part shows its name, lowest price and photograph, and markup in a maker’s name stays text', async () => {
  const { head, status } = await at('/parts/' + id);
  assert.equal(status, 200);
  assert.match(head, /og:title" content="كوليهات بريك، A &quot;B&quot; &lt;C&gt;"/);
  assert.match(head, /\$32\.50/);
  assert.match(head, new RegExp(`og:image" content="${origin}/img/share/brake_pads.jpg"`));
  assert.match(head, new RegExp(`canonical" href="${origin}/parts/${id}"`));
  const data = JSON.parse(/ld\+json">(.*)<\/script>/.exec(head)[1]);
  assert.deepEqual(
    [data.offers.lowPrice, data.offers.highPrice, data.offers.offerCount],
    ['32.50', '40.00', 2],
  );
  assert.equal(head.match(/<\/script>/g).length, 1);
  // With nothing for sale there is no price to claim.
  const bare = await at('/parts/' + id, heads({ part: async () => ({ ...part, offers: [] }) }));
  assert.doesNotMatch(bare.head, /"offers"|\$/);
});
test('what is gone answers 404, and a database that is away costs only the preview', async () => {
  const gone = await at('/parts/' + id, heads({ part: missing }));
  assert.equal(gone.status, 404);
  assert.match(gone.head, /noindex/);
  const away = await at('/parts/' + id, heads({ part: async () => Promise.reject(new Error('down')) }));
  assert.equal(away.status, 200);
  assert.match(away.head, /<title>/);
});
test('a shared car says the owner wrote it, and keeps out of search engines with every personal page', async () => {
  const shared = async () => ({
    car: { make: 'Toyota', makeAr: 'تويوتا', model: 'Corolla', modelAr: 'كورولا', year: 2016, body: 'sedan' },
    odometer: { km: 84000 },
    entries: [{}, {}],
  });
  const { head } = await at('/car/' + 'a'.repeat(22), heads({}, { shared }));
  assert.match(head, /كورولا 2016/);
  assert.match(head, /كتبها صاحبها/);
  assert.match(head, /toyota-corolla-2016\.jpg/);
  assert.match(head, /noindex/);
  assert.doesNotMatch(head, /canonical|og:url/);
  for (const path of ['/garage/' + id, '/orders', '/admin', '/supplier'])
    assert.match((await at(path)).head, /noindex/, path);
  for (const path of ['/', '/parts', '/parts?kind=battery', '/lights'])
    assert.doesNotMatch((await at(path)).head, /noindex/, path);
});
test('every kind and every car has a picture to share, and the map lists what can be found', async () => {
  const picture = name => new URL(`../../web/public/img/share/${name}.jpg`, import.meta.url);
  for (const k of Object.keys(kinds)) assert.ok(existsSync(picture(k)), k);
  for (const g of generations) assert.ok(existsSync(picture(g[4])), g[4]);
  for (const b of ['sedan', 'hatch', 'suv', 'pickup', 'van']) assert.ok(existsSync(picture('body-' + b)), b);
  const map = await heads().sitemap(origin);
  assert.ok(map.includes(`<loc>${origin}/parts/${id}</loc>`) && map.includes('kind=battery'));
  assert.doesNotMatch(map, /garage|admin|\/car\//);
  assert.match(heads().robots(origin, true), /Disallow: \/\n/);
  assert.match(heads().robots(origin, false), /Sitemap: https:/);
});

test('public previews set realistic expectations for service contacts and roadside help', async () => {
  assert.match((await at('/services')).head, /اتّصل بالمحل/);
  assert.match((await at('/roadside')).head, /ما بيبعت ونش/);
});
