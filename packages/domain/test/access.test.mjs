import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccess } from '../src/access.mjs';
const ctx = {
  accountId: 'a',
  status: 'active',
  memberships: [{ organizationId: 'o', organizationStatus: 'active', role: 'supplier' }],
};
test('own vehicle only', () => {
  assert.equal(canAccess(ctx, 'vehicle:read', { ownerId: 'a' }), true);
  assert.equal(canAccess(ctx, 'vehicle:read', { ownerId: 'b' }), false);
});
test('organization isolation', () => {
  assert.equal(canAccess(ctx, 'offer:write', { organizationId: 'o' }), true);
  assert.equal(canAccess(ctx, 'offer:write', { organizationId: 'other' }), false);
});
test('default deny and suspended account', () => {
  assert.equal(canAccess(ctx, 'payment:reconcile', { organizationId: 'o' }), false);
  assert.equal(canAccess({ ...ctx, status: 'suspended' }, 'offer:write', { organizationId: 'o' }), false);
});
test('mechanic must be assigned', () => {
  const m = {
    ...ctx,
    memberships: [{ organizationId: 'o', organizationStatus: 'active', role: 'mechanic' }],
  };
  assert.equal(canAccess(m, 'job:quote', { organizationId: 'o', assignedAccountId: 'b' }), false);
  assert.equal(canAccess(m, 'job:quote', { organizationId: 'o', assignedAccountId: 'a' }), true);
});
test('unknown roles denied', () =>
  assert.equal(
    canAccess(
      { ...ctx, memberships: [{ organizationId: 'o', organizationStatus: 'active', role: 'constructor' }] },
      'offer:write',
      { organizationId: 'o' },
    ),
    false,
  ));
