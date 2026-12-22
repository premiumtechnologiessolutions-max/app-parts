import test from 'node:test';
import assert from 'node:assert/strict';
import { expireRoadsideBatch } from '../src/roadside-expiry-worker.mjs';
test('bounds batch size', async () =>
  assert.rejects(expireRoadsideBatch({ query: async () => assert.fail() }, { limit: 101 }), RangeError));
test('counts successful, stale and failed expirations', async () => {
  let n = 0;
  const result = await expireRoadsideBatch({
    query: async () => {
      n++;
      if (n === 1) return { rows: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
      if (n === 4) throw Error('database');
      return { rows: [{ expired: n === 2 }] };
    },
  });
  assert.deepEqual(result, { scanned: 3, expired: 1, skipped: 1, failed: 1 });
});
