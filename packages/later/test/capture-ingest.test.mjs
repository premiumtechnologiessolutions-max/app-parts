import test from 'node:test';
import assert from 'node:assert/strict';
import { createCaptureIngest } from '../src/capture-ingest.mjs';
const event = {
  type: 'capture.succeeded',
  provider: 'fixture',
  eventId: 'evt',
  reference: 'ref',
  currency: 'USD',
  amountMinor: '100',
};
test('verified event stored with raw digest', async () => {
  const ingest = createCaptureIngest({
    provider: 'fixture',
    verify: async () => event,
    client: {
      query: async (sql, args) => {
        assert.equal(args[4], '100');
        assert.match(args[5], /^[a-f0-9]{64}$/);
        return { rows: [{ inserted: true }] };
      },
    },
  });
  assert.equal((await ingest(Buffer.from('fixture'), {})).inserted, true);
});
test('verification failure never writes', async () => {
  const ingest = createCaptureIngest({
    provider: 'fixture',
    verify: async () => {
      throw Error('bad signature');
    },
    client: { query: async () => assert.fail('unexpected write') },
  });
  await assert.rejects(ingest(Buffer.from('fixture'), {}), /bad signature/);
});
test('provider mismatch never writes', async () => {
  const ingest = createCaptureIngest({
    provider: 'other',
    verify: async () => event,
    client: { query: async () => assert.fail('unexpected write') },
  });
  await assert.rejects(ingest(Buffer.from('fixture'), {}), /Provider mismatch/);
});
