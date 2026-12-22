import test from 'node:test';
import assert from 'node:assert/strict';
import { createCaptureSettlement } from '../src/capture-settlement.mjs';
test('settlement delegates to atomic database function', async () => {
  const settle = createCaptureSettlement({
    query: async (sql, args) => {
      assert.match(sql, /settle_capture/);
      assert.deepEqual(args.slice(0, 2), ['fixture', 'event']);
      return { rows: [{ outcome: 'settled' }] };
    },
  });
  assert.equal((await settle('fixture', 'event')).outcome, 'settled');
});
test('invalid event never queries database', async () =>
  assert.rejects(createCaptureSettlement({ query: async () => assert.fail() })('', 'event'), TypeError));
