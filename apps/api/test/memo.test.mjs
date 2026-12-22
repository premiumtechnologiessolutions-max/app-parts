import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemo } from '../src/memo.mjs';

test('many people asking at once ask the database once, until the answer is old', async () => {
  let now = 0,
    asked = 0;
  const memo = createMemo({ ttl: 100, now: () => now });
  const ask = () => memo.get('q', async () => ++asked);
  assert.deepEqual(await Promise.all([ask(), ask(), ask()]), [1, 1, 1]);
  now = 99;
  assert.equal(await ask(), 1);
  now = 100;
  assert.equal(await ask(), 2);
});
test('a failure is not kept, and a change is seen at once, even by a question already on its way', async () => {
  const memo = createMemo();
  await assert.rejects(memo.get('q', () => Promise.reject(new Error('down'))));
  let release;
  const old = memo.get('q', () => new Promise(r => (release = () => r('old'))));
  memo.clear();
  const fresh = memo.get('q', async () => 'new');
  release();
  assert.deepEqual(await Promise.all([old, fresh, memo.get('q')]), ['old', 'new', 'new']);
});
test('it never grows past its size', async () => {
  const memo = createMemo({ size: 2 });
  let asked = 0;
  const ask = k => memo.get(k, async () => ++asked);
  await ask('a');
  await ask('b');
  await ask('c'); // pushes a out
  await ask('b');
  assert.equal(asked, 3);
  await ask('a');
  assert.equal(asked, 4);
});
