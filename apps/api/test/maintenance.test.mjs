import test from 'node:test';
import assert from 'node:assert/strict';
import { createMaintenanceService } from '../src/maintenance.mjs';
const id = '00000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' },
  input = {
    category: 'Oil',
    description: 'Oil change',
    performedAt: '2020-01-01T00:00:00Z',
    odometerKm: 100,
  };
test('maintenance write scoped in SQL', async () => {
  const s = createMaintenanceService({
    query: async (sql, args) => {
      assert.match(sql, /v.owner_id=\$3/);
      assert.equal(args[2], id);
      return { rows: [{ id }] };
    },
  });
  assert.equal((await s.add(ctx, id, input)).id, id);
});
test('reject negative odometer and forged fields', async () => {
  const s = createMaintenanceService({});
  await assert.rejects(s.add(ctx, id, { ...input, odometerKm: -1 }), { status: 400 });
  await assert.rejects(s.add(ctx, id, { ...input, ownerId: id }), { status: 400 });
});
test('missing or inaccessible vehicle returns 404', async () => {
  const s = createMaintenanceService({ query: async () => ({ rows: [] }) });
  await assert.rejects(s.list(ctx, id), { status: 404 });
  await assert.rejects(s.add(ctx, id, input), { status: 404 });
});
test('unauthenticated read denied', async () =>
  assert.rejects(createMaintenanceService({}).list(null, id), { status: 401 }));
