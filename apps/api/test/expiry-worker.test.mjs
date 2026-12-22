import test from 'node:test';
import assert from 'node:assert/strict';
import { expireBatch } from '../src/expiry-worker.mjs';
test('bounded scan and independent settlements', async () => {
  let calls = 0;
  const client = {
    query: async (sql, args) => {
      calls++;
      if (calls === 1) {
        assert.deepEqual(args, [2]);
        return { rows: [{ id: 'a' }, { id: 'b' }] };
      }
      if (calls === 2) throw Error('temporary');
      return { rows: [{ expired: true }] };
    },
  };
  assert.deepEqual(await expireBatch(client, { limit: 2 }), { scanned: 2, expired: 1, failed: 1 });
});
test('reject unbounded scan', async () => assert.rejects(expireBatch({}, { limit: 101 }), RangeError));
test('already settled order is harmless', async () => {
  const client = {
    query: async sql => ({ rows: sql.startsWith('SELECT o.id') ? [{ id: 'a' }] : [{ expired: false }] }),
  };
  assert.deepEqual(await expireBatch(client), { scanned: 1, expired: 0, failed: 0 });
});
