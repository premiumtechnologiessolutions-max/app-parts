import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupplierService } from '../src/supplier-service.mjs';
const id = '00000000-0000-0000-0000-000000000001',
  ctx = { accountId: id, status: 'active' },
  input = { partId: id, condition: 'new', currency: 'USD', unitMinor: 1200, stock: 5 };
test('draft uses trusted actor and bound arguments', async () => {
  const s = createSupplierService({
    query: async (sql, args) => {
      assert.match(sql, /create_supplier_offer/);
      assert.deepEqual(args.slice(1), [id, id, id, 'new', 'USD', 1200, 5]);
    },
  });
  assert.equal((await s.createDraft(ctx, id, input)).status, 'draft');
});
test('reject negative stock and forged actor', async () => {
  const s = createSupplierService({});
  await assert.rejects(s.createDraft(ctx, id, { ...input, stock: -1 }), { status: 400 });
  await assert.rejects(s.createDraft(ctx, id, { ...input, actor: id }), { status: 400 });
});
test('database authorization failure mapped to forbidden', async () => {
  const s = createSupplierService({
    query: async () => {
      throw Object.assign(new Error(), { code: '42501' });
    },
  });
  await assert.rejects(s.createDraft(ctx, id, input), { status: 403 });
});
