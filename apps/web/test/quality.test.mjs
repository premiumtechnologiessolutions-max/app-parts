import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '../public/js/api.js';
import { pageFrom, pager, partCard } from '../public/js/components.js';
import { draft, forgetSessionForms } from '../public/js/memory.js';
import { market } from '../public/js/domain/market.mjs';
import {
  plans,
  example,
  validAmount,
  readPolicies,
  savePolicy,
  parseLimit,
  decimal,
  checkedRatings,
  saveQuote,
  readQuotes,
} from '../public/js/insurance-data.js';
import { quoteKey, removeQuotes } from '../public/js/quote-storage.js';

test('checkout retries stay idempotent without tab storage and distinguish vehicles', () => {
  const key = draft.requestId('offer', 1, 'car1');
  assert.equal(draft.requestId('offer', 1, 'car1'), key);
  assert.notEqual(draft.requestId('offer', 1, 'car2'), key);
  draft.remember = false;
  draft.contact = { address: 'Example' };
  forgetSessionForms();
  assert.equal(draft.remember, null);
  assert.deepEqual(draft.contact, {});
  assert.notEqual(draft.requestId('offer', 1, 'car1'), key);
});

test('published illustrations are time, provider, vehicle and coverage limited', () => {
  assert.deepEqual(Object.keys(plans).sort(), [...market.insurers].sort());
  const checked = Date.parse('2026-12-27');
  assert.equal(example('adir', 'b', 'sedan', checked), null);
  assert.equal(example('medgulf', 'a', 'sedan', checked), null);
  assert.equal(example('medgulf', 'm', 'van', checked), null);
  assert.equal(example('medgulf', 'b', 'sedan', Date.parse('2027-03-26')), null);
  assert.deepEqual(example('medgulf', 'b', 'sedan', checked).amounts, [45]);
  assert.deepEqual(example('medgulf', 'm', 'sedan', checked).limits, [500000, 750000, 1000000]);
});
test('corrupt insurance data cannot become a price or community score', () => {
  for (const value of [null, NaN, Infinity, 0, 0.001, 1000000, '20', [], {}])
    assert.equal(validAmount(value), false);
  for (const value of [20, 0.01, 150.29, 999999]) assert.ok(validAmount(value));
  const score = { insurer: 'adir', votes: 12, score: 3.5, mine: null };
  assert.deepEqual(checkedRatings([score]), [score]);
  for (const value of [
    null,
    {},
    [{}],
    [{ ...score, score: 6 }],
    [{ ...score, votes: 0 }],
    [{ ...score, mine: 2.5 }],
  ])
    assert.throws(() => checkedRatings(value));
});
test('quotes merge across tabs, respect vehicle and policy, and fail atomically', t => {
  const data = new Map(),
    prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) },
  });
  t.after(() =>
    prev ? Object.defineProperty(globalThis, 'localStorage', prev) : delete globalThis.localStorage,
  );
  const a = quoteKey('car', 'b'),
    b = quoteKey('car', 'm'),
    c = quoteKey('second', 'b');
  data.set(a, '{"adir":150.29}');
  assert.equal(readPolicies(a).adir.premium, 15029);
  const issued = 'lb_' + 'a'.repeat(32);
  savePolicy(a, issued, readPolicies(a).adir);
  assert.equal(readPolicies(a)[issued].premium, 15029);
  savePolicy(a, issued, null);
  saveQuote(a, 'medgulf', 55);
  assert.equal(JSON.parse(data.get(a)).adir.premium, 15029);
  assert.equal(parseLimit('١٠٠٠٠٠٠٫٠١'), 100000001);
  assert.equal(decimal(100000001), '1000000.01');
  assert.equal(parseLimit('1e4'), null);
  assert.throws(() => savePolicy(a, 'adir', { ...readPolicies(a).adir, limit: -1 }));
  data.set(a, '{"fake":9,"medgulf":-10}');
  assert.deepEqual(readQuotes(a), {});
  saveQuote(a, 'adir', 40);
  saveQuote(a, 'medgulf', 42);
  saveQuote(b, 'adir', 70);
  saveQuote(c, 'adir', 30);
  assert.throws(() => saveQuote(a, 'adir', 0));
  assert.deepEqual(readQuotes(a), { adir: 40, medgulf: 42 });
  saveQuote(a, 'adir', null);
  assert.deepEqual(readQuotes(a), { medgulf: 42 });
  removeQuotes('car');
  assert.deepEqual(readQuotes(a), {});
  assert.deepEqual(readQuotes(b), {});
  assert.deepEqual(readQuotes(c), { adir: 30 });
  globalThis.localStorage.setItem = () => {
    throw Error('quota');
  };
  assert.throws(() => saveQuote(c, 'adir', 40));
  assert.deepEqual(readQuotes(c), { adir: 30 });
});
test('an HTTP success with an unreadable payload cannot masquerade as a successful write', async t => {
  const send = t.mock.method(globalThis, 'fetch', async () => new Response('<not-json>'));
  await assert.rejects(api.cancelOrder('fixture'), { code: 'INVALID_RESPONSE' });
  send.mock.mockImplementation(async () => Response.json({}));
  await assert.rejects(api.part('fixture'), { code: 'INVALID_RESPONSE' });
  send.mock.mockImplementation(async () => Response.json({ data: { me: {} } }));
  await assert.rejects(api.config(), { code: 'INVALID_RESPONSE' });
  send.mock.mockImplementation(async () => {
    throw Error('offline');
  });
  await assert.rejects(api.config(), { code: 'OFFLINE' });
});
test('navigation retains the seller behind a claim and hides unavailable page links', () => {
  const card = partCard(
    {
      id: 'a',
      name: { ar: 'x', en: 'x' },
      kind: 'brake_pads',
      description: '',
      offers: 2,
      fit: 'claimed',
      claim: { offer: 'real', condition: 'used', unitMinor: '500' },
      prices: { used: '300' },
    },
    'used',
  );
  assert.match(card.s, /href="\/parts\/a\?offer=real"/);
  assert.match(card.s, /\$5/);
  for (const invalid of ['0', '-1', '1.5', '01', '999999999'])
    assert.equal(pageFrom(new URLSearchParams({ page: invalid })), 1);
  const link = n => '/parts?page=' + n;
  assert.equal(pager({ page: 1, truncated: false }, link), '');
  assert.match(pager({ page: 1, truncated: true }, link).s, /href="\/parts\?page=2"/);
  assert.doesNotMatch(pager({ page: 2, truncated: false }, link).s, /rel="next"/);
});
