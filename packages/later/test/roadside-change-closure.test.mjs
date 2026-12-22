import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRoadsideChangeWithdrawal,
  expireRoadsideChangeBatch,
} from '../src/roadside-change-closure.mjs';
const id = '50000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' },
  input = { changeId: id, version: 9 };
test('withdrawal binds actor and fixed terminal kind', async () => {
  const withdraw = createRoadsideChangeWithdrawal({
    query: async (sql, args) => {
      assert.match(sql, /close_roadside_change/);
      assert.deepEqual(args.slice(0, 4), [id, id, 9, 'withdrawn']);
      return { rows: [{ version: 10 }] };
    },
  });
  assert.deepEqual(await withdraw(ctx, input), { changeId: id, state: 'withdrawn', version: 10 });
});
test('withdrawal rejects client actor, forced expiry and stale authorization', async () => {
  const withdraw = createRoadsideChangeWithdrawal({ query: async () => assert.fail() });
  for (const extra of [{ actorId: id }, { kind: 'expired' }, { version: -1 }])
    await assert.rejects(withdraw(ctx, { ...input, ...extra }), e => e.status === 422);
  await assert.rejects(withdraw({ ...ctx, status: 'suspended' }, input), e => e.status === 401);
});
test('expiry worker has bounded candidates and preserves skip/failure distinction', async () => {
  let query = 0;
  const result = await expireRoadsideChangeBatch(
    {
      query: async (sql, args) => {
        query++;
        if (query === 1) {
          assert.deepEqual(args, [3]);
          assert.match(sql, /DISTINCT ON/);
          return {
            rows: [
              { id: 'a', version: 2 },
              { id: 'b', version: 4 },
              { id: 'c', version: 5 },
            ],
          };
        }
        assert.equal(args[1], null);
        assert.equal(args[3], 'expired');
        if (query === 2) {
          assert.equal(args[2], 2);
          return { rows: [{ version: 3 }] };
        }
        if (query === 3) throw Object.assign(Error(), { code: '40001' });
        throw Error('database unavailable');
      },
    },
    { limit: 3 },
  );
  assert.deepEqual(result, { scanned: 3, expired: 1, skipped: 1, failed: 1 });
});
test('expiry batch rejects an invalid size', async () =>
  assert.rejects(
    expireRoadsideChangeBatch({ query: async () => assert.fail() }, { limit: 101 }),
    RangeError,
  ));
