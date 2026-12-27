import { usdText } from '../src/money.mjs';
import { marketAmount } from '../src/market.mjs';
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

test('country decimals are exact, without implicit settlement or currency conversion', () => {
  assert.deepEqual(marketAmount('JO', '١٢٣٫٤٥٦'), {
    market: 'JO',
    currency: 'JOD',
    minor: '123456',
    digits: 3,
  });
  assert.equal(marketAmount('KW', '900719925474099.123').minor, '900719925474099123');
  assert.equal(marketAmount('LB', '1.234'), null);
  assert.equal(marketAmount('IQ', '1.2', 'settlement'), null);
  assert.equal(marketAmount('LB', '1.2', 'settlement').currency, 'USD');
  for (const v of ['1,23', '-1', '1e2', '12.3456', 20]) assert.equal(marketAmount('KW', v), null);
});

test('minor unit rendering preserves full cent precision and rejects lossy inputs', () => {
  assert.equal(usdText('9007199254740993', { group: true }), '90,071,992,547,409.93');
  assert.equal(usdText(0, { fixed: true }), '0.00');
  assert.equal(usdText(5n), '0.05');
  assert.equal(usdText(-2), '-0.02');
  assert.equal(usdText('1200'), '12');
  for (const input of ['', '1.25', null, Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => usdText(input), RangeError);
});
