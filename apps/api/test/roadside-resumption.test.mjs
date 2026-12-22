import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoadsideCustomerRelease, createRoadsideResume } from '../src/roadside-resumption.mjs';
const accountId = '50000000-0000-0000-0000-000000000001';
const assignmentId = '50000000-0000-0000-0000-000000000002';
const assessmentId = '50000000-0000-0000-0000-000000000003';
const ctx = { accountId, status: 'active' },
  input = { assignmentId, assessmentId, version: 8 };
for (const [name, factory, fn, state] of [
  ['release', createRoadsideCustomerRelease, 'authorize_roadside_customer_release', 'stopped'],
  ['resume', createRoadsideResume, 'resume_roadside_service', 'resumed'],
]) {
  test(name + ' binds actor, assessment, expected version and generated IDs', async () => {
    const command = factory({
      query: async (sql, args) => {
        assert.match(sql, new RegExp(fn));
        assert.deepEqual(args.slice(1, 5), [assignmentId, accountId, 8, assessmentId]);
        assert.match(args[0], /^[a-f0-9-]{36}$/);
        assert.match(args[5], /^[a-f0-9-]{36}$/);
        assert.notEqual(args[0], args[5]);
        return { rows: [{ version: 9 }] };
      },
    });
    const response = await command(ctx, input);
    assert.equal(response.executionState, state);
    assert.equal(response.version, 9);
  });
  test(name + ' rejects caller-supplied actor and grant bypass', async () => {
    const command = factory({ query: async () => assert.fail('unexpected query') });
    for (const injection of [
      { actorId: accountId },
      { releaseId: accountId },
      { force: true },
      { version: -1 },
      { assessmentId: 'bad' },
    ])
      await assert.rejects(command(ctx, { ...input, ...injection }), e => e.status === 422);
  });
  test(
    name + ' requires active identity',
    async () =>
      await assert.rejects(
        factory({ query: async () => assert.fail() })({ ...ctx, status: 'suspended' }, input),
        e => e.status === 401,
      ),
  );
  test(name + ' maps authoritative rejection without reporting success', async () => {
    for (const [code, status] of [
      ['42501', 403],
      ['P0002', 404],
      ['40001', 409],
      ['23505', 409],
    ]) {
      await assert.rejects(
        factory({
          query: async () => {
            throw Object.assign(Error(), { code });
          },
        })(ctx, input),
        e => e.status === status,
      );
    }
  });
}
