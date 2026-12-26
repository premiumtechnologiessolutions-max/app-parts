import test from 'node:test';
import assert from 'node:assert/strict';
import { country, deployment, packs, validatePacks, blockers, requirements } from '../src/market.mjs';
test('pack identity is ISO, previews have no settlement, no launch by flag', () => {
  for (const p of packs) {
    assert.equal(country(p.code), p);
    assert.throws(() => country(p.prefix));
    assert.equal(deployment(p.code, 'preview').pack, p);
    assert.equal(blockers(p, Date.now()).length, 18);
    if (p.code === 'LB') continue;
    assert.equal(p.settlement, null);
    assert.deepEqual(p.emergency, {});
    assert.throws(() => deployment(p.code));
  }
  assert.throws(() => deployment('LB', 'true'));
  assert.equal(country('KW').localCurrency.digits, 3);
  assert.throws(() => validatePacks([packs[0], packs[0]]));
  assert.throws(() => validatePacks([{ ...packs[0], emergency: { a: 111 } }]));
  assert.throws(() => validatePacks([{ ...packs[0], zone: 'wrong' }]));
  assert.throws(() => validatePacks([{ ...packs[0], localCurrency: { code: 'KWD', digits: 1.5 } }]));
  assert.equal(Object.isFrozen(packs[1].address), true);
});
test('incomplete and expired evidence does not count', () => {
  const item = {
    status: 'approved',
    owner: 'reviewer',
    url: 'https://example.test',
    confidence: 'verified',
    checked: '2026-01-01',
    reviewBy: '2026-02-01',
  };
  const sample = { evidence: { supply: item } };
  assert.equal(blockers(sample, Date.parse('2026-01-11')).length, requirements.length - 1);
  assert.equal(blockers(sample, Date.parse('2026-02-01')).length, requirements.length);
});
