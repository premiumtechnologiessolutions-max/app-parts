import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCount, parseDollars } from '../src/money.mjs';
import { checkDelivery, checkNewPart, checkOffer } from '../src/offer.mjs';
import { fitWithClaim } from '../src/fitment.mjs';
import { kinds } from '../src/taxonomy.mjs';

test('money is read the way people here type it, and never guessed', () => {
  for (const [typed, cents] of [
    ['35', 3500],
    ['35.5', 3550],
    ['35,50', 3550],
    ['1,200', 120000],
    ['$ 0.05', 5],
    ['٣٥٫٥', 3550],
    ['٠', 0],
    ['1,200.75', 120075],
  ])
    assert.equal(parseDollars(typed), cents, typed);
  for (const bad of [
    '',
    ' ',
    '-5',
    '1.234',
    '1e3',
    '35 ل.ل',
    '1.2.3',
    'abc',
    '99999999',
    35,
    null,
    undefined,
  ])
    assert.equal(parseDollars(bad), null, String(bad));
});
test('a quantity is a whole number', () => {
  assert.deepEqual([' 4 ', '٠', '9999'].map(parseCount), [4, 0, 9999]);
  for (const bad of ['', '1.5', '-1', '10000', 'x', 4]) assert.equal(parseCount(bad), null);
});
test('price and stock errors come back together; a free part is a mistake, no stock is not', () => {
  assert.deepEqual(checkOffer({ price: '0', stock: '' }).errors, {
    price: 'INVALID_PRICE',
    stock: 'INVALID_STOCK',
  });
  assert.deepEqual(checkOffer({ price: '12', stock: '0' }), { value: { price: 1200, stock: 0 }, errors: {} });
});
test('delivery can be free but not unanswered or absurd', () => {
  assert.deepEqual(['0', '3', '500', '501', '', undefined].map(checkDelivery), [
    0,
    300,
    50000,
    null,
    null,
    null,
  ]);
});
test('a new part is tidied, and every wrong field is named', () => {
  assert.deepEqual(
    checkNewPart(
      { kind: 'brake_pads', maker: '  Demo   Co ', number: 'ab-12 3', description: 'front | rear' },
      kinds,
    ),
    {
      value: { kind: 'brake_pads', maker: 'Demo Co', number: 'AB-12 3', description: 'front / rear' },
      errors: {},
    },
  );
  const { errors } = checkNewPart({ kind: 'constructor', maker: 'x', number: 'رقم', description: '' }, kinds);
  assert.deepEqual(Object.keys(errors).sort(), ['description', 'kind', 'maker', 'number']);
});
test("a supplier's word fills a silence and nothing else", () => {
  const of = (status, requiresReview, claimed) => fitWithClaim({ status, requiresReview }, claimed);
  assert.equal(of('unknown', false, true), 'claimed');
  assert.equal(of('unknown', false, false), 'unknown');
  assert.equal(of('unknown', true, true), 'unknown');
  assert.equal(of('incompatible', false, true), 'incompatible');
  assert.equal(of('verified', false, true), 'verified');
});
test('only a used part may come without a number, and only when that is said', () => {
  const part = { kind: 'k', maker: 'Demo', number: '', description: 'left' };
  const check = (more, condition) => checkNewPart({ ...part, ...more }, { k: {} }, condition);
  assert.deepEqual(check({ unnumbered: true }, 'used').errors, {});
  assert.equal(check({ unnumbered: true, number: 'A-1' }, 'used').value.number, undefined);
  for (const [more, condition] of [
    [{ unnumbered: true }, 'new'],
    [{ unnumbered: true }, undefined],
    [{}, 'used'],
  ])
    assert.deepEqual(check(more, condition).errors, { number: 'INVALID_NUMBER' });
});

test('part kinds cannot be supplied as an array or inherited property', () => {
  const part = { kind: 'oil_filter', maker: 'Test', number: 'A1', description: 'Filter' };
  assert.deepEqual(checkNewPart(part, kinds, 'new').errors, {});
  for (const kind of [['oil_filter'], 'constructor', 'toString', { name: 'oil_filter' }])
    assert.equal(checkNewPart({ ...part, kind }, kinds, 'new').errors.kind, 'INVALID_KIND');
});
