import test from 'node:test';
import assert from 'node:assert/strict';
import { carHint } from '../public/js/car-answers.js';
import { suggest, matchKinds } from '../public/js/domain/taxonomy.mjs';
const makes = [{ make: 'Toyota', makeAr: 'تويوتا', models: [{ model: 'Corolla', modelAr: 'كورولا' }] }];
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
  })) {
    assert.deepEqual(matchKinds(q), [kind], q);
    assert.equal(suggest(q)[0]?.kind, kind, q);
  }
});
