import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoadsideAssessment } from '../src/roadside-assessment.mjs';
const id = '50000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' },
  input = {
    assignmentId: id,
    version: 4,
    findings: 'Battery requires testing',
    recommendation: 'Inspect battery',
    safetyState: 'unknown',
  };
test('uses authenticated actor and preserves unknown safety', async () => {
  const record = createRoadsideAssessment({
    query: async (sql, args) => {
      assert.equal(args[2], id);
      assert.equal(args[6], 'unknown');
      return { rows: [{ version: 5 }] };
    },
  });
  assert.equal((await record(ctx, input)).version, 5);
});
test('rejects blank findings', async () =>
  assert.rejects(
    createRoadsideAssessment({ query: async () => assert.fail() })(ctx, { ...input, findings: ' ' }),
  ));
test('rejects client supplied actor', async () =>
  assert.rejects(
    createRoadsideAssessment({ query: async () => assert.fail() })(ctx, { ...input, actorId: id }),
  ));
test('maps stale version conflict', async () =>
  assert.rejects(
    createRoadsideAssessment({
      query: async () => {
        throw Object.assign(Error(), { code: '40001' });
      },
    })(ctx, input),
    e => e.status === 409,
  ));
