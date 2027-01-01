import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupplierDesk } from '../src/supplier-desk.mjs';
import { createCustomer } from '../src/customer.mjs';
import { createSessions, deviceCode, hashToken } from '../src/session.mjs';

const id = '00000000-0000-4000-8000-000000000001',
  ctx = { accountId: id };
const untouched = { query: () => assert.fail('queried') };
const failing = (code, detail) => ({
  query: async () => {
    throw Object.assign(new Error('x'), { code, detail });
  },
});
const fresh = {
  organizationId: id,
  part: { kind: 'brake_pads', maker: 'Demo', number: 'X-1', description: 'front' },
  condition: 'new',
  price: '12,5',
  stock: '3',
  fits: [id],
};
test('a new part is checked whole, and the answer names every wrong field', async () => {
  const { publish } = createSupplierDesk(untouched);
  await assert.rejects(
    publish(ctx, { ...fresh, price: 'x', stock: '', part: { ...fresh.part, kind: '', number: 'رقم' } }),
    {
      status: 422,
      fields: {
        kind: 'INVALID_KIND',
        number: 'INVALID_NUMBER',
        price: 'INVALID_PRICE',
        stock: 'INVALID_STOCK',
      },
    },
  );
  for (const change of [
    { organizationId: 'x' },
    { condition: 'broken' },
    { fits: ['x'] },
    { fits: undefined },
    { partId: id },
    { part: undefined },
    { status: 'active' },
  ])
    await assert.rejects(publish(ctx, { ...fresh, ...change }), { code: 'INVALID_OFFER', status: 400 });
});
test('publishing sends cents and the session account to the database', async () => {
  let args;
  const { publish } = createSupplierDesk({
    query: async (_, a) => {
      args = a;
      return { rows: [{ id: 'new' }] };
    },
  });
  assert.deepEqual(await publish(ctx, fresh), { id: 'new' });
  assert.equal(args[1], id);
  assert.deepEqual(args.slice(4), ['brake_pads', 'Demo', 'X-1', 'front', 'new', 1250, 3, [id]]);
  await publish(ctx, {
    ...fresh,
    condition: 'used',
    part: { ...fresh.part, number: undefined, unnumbered: true },
  });
  assert.equal(args[6], null);
});
test('a second offer for the same part leads to the first one', async () => {
  await assert.rejects(createSupplierDesk(failing('AP002', 'other')).publish(ctx, fresh), {
    code: 'ALREADY_LISTED',
    status: 409,
    fields: { offerId: 'other' },
  });
  await assert.rejects(createSupplierDesk(failing('42501')).publish(ctx, fresh), { status: 403 });
});
test('an edit says what it was based on, and held stock is protected', async () => {
  const edit = { version: 1, seen: 3, price: '10', stock: '1', fits: [] };
  const { save } = createSupplierDesk(untouched);
  for (const change of [
    { seen: undefined },
    { version: -1 },
    { fits: 'all' },
    { fitRevision: [42] },
    { unitMinor: 1 },
  ])
    await assert.rejects(save(ctx, id, { ...edit, ...change }), { status: 400 });
  await assert.rejects(createSupplierDesk(failing('AP003')).save(ctx, id, edit), {
    status: 422,
    fields: { stock: 'STOCK_RESERVED' },
  });
  await assert.rejects(createSupplierDesk(failing('40001')).save(ctx, id, edit), { code: 'OFFER_CONFLICT' });
});
test('someone else’s offer or shop looks like one that does not exist', async () => {
  const none = createSupplierDesk({ query: async () => ({ rows: [] }) });
  for (const ask of [
    none.offer(ctx, id),
    none.setPhone(ctx, id, { phone: '01 234 567' }),
    none.addDevice(ctx, id),
    createSupplierDesk(failing('42501')).setStatus(ctx, id, { version: 0, status: 'paused' }),
  ])
    await assert.rejects(ask, { status: 404 });
});
test('the shop phone is checked and stored in one form', async () => {
  await assert.rejects(createSupplierDesk(untouched).setPhone(ctx, id, { phone: '12' }), {
    status: 422,
    fields: { shopPhone: 'INVALID_PHONE' },
  });
  let args;
  await createSupplierDesk({
    query: async (_, a) => {
      args = a;
      return { rows: [{}] };
    },
  }).setPhone(ctx, id, { phone: '٠١ ٢٣٤ ٥٦٧' });
  assert.equal(args[0], '+9611234567');
});
test('confirming needs a delivery fee, zero included, and a shop phone', async () => {
  for (const delivery of ['', 'x', '501', undefined])
    await assert.rejects(createCustomer(untouched).confirmOrder(ctx, id, { version: 0, delivery }), {
      code: 'INVALID_DELIVERY',
    });
  let args;
  const c = createCustomer({
    query: async (_, a) => {
      args = a;
      return { rows: [{}] };
    },
  });
  await c.confirmOrder(ctx, id, { version: 0, delivery: '0' });
  assert.equal(args[3], 0);
  await assert.rejects(
    createCustomer(failing('AP001')).confirmOrder(ctx, id, { version: 0, delivery: '3' }),
    { code: 'SHOP_PHONE_MISSING' },
  );
});
test('a total that changed is never agreed to by accident', async () => {
  await assert.rejects(createCustomer(untouched).agree(ctx, id, {}), { status: 400 });
  await assert.rejects(createCustomer(failing('40001')).agree(ctx, id, { version: 1 }), {
    code: 'TOTAL_CHANGED',
    status: 409,
  });
});
test('a device code survives being read out loud and typed badly, and only its digest is stored', async () => {
  const codes = Array.from({ length: 200 }, deviceCode);
  assert.ok(codes.every(c => /^[0-9A-HJKMNP-TV-Z]{8}$/.test(c)));
  assert.equal(new Set(codes).size, 200);
  let args;
  const { redeemInvite } = createSessions({
    query: async (_, a) => {
      args = a;
      return { rows: [{ id }] };
    },
  });
  await redeemInvite(ctx, ' o1l2-abcd ');
  assert.ok(args[0].equals(hashToken('0112ABCD')));
  for (const bad of ['', 'ABC', 'ABCDEFGU', 'ا'.repeat(8), null])
    await assert.rejects(createSessions(untouched).redeemInvite(ctx, bad), { code: 'INVITE_UNAVAILABLE' });
});
