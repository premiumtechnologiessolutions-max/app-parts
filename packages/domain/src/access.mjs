// Context must be loaded server-side from authenticated identity and trusted storage.
const grants = Object.freeze({
  supplier: ['offer:write', 'inventory:write'],
  mechanic: ['job:assess', 'job:quote'],
  tow: ['job:recover'],
  dispatcher: ['job:assign', 'job:escalate'],
  finance: ['payment:reconcile'],
  support: ['case:review'],
  org_admin: ['membership:manage'],
});
export function canAccess(ctx, action, resource) {
  if (!ctx || ctx.status !== 'active' || typeof ctx.accountId !== 'string' || !ctx.accountId || !resource)
    return false;
  if (action === 'vehicle:read' || action === 'vehicle:write') return resource.ownerId === ctx.accountId;
  if (
    typeof resource.organizationId !== 'string' ||
    !resource.organizationId ||
    !Array.isArray(ctx.memberships)
  )
    return false;
  return ctx.memberships.some(
    m =>
      m &&
      m.organizationId === resource.organizationId &&
      m.organizationStatus === 'active' &&
      Object.hasOwn(grants, m.role) &&
      grants[m.role].includes(action) &&
      (!['mechanic', 'tow'].includes(m.role) || resource.assignedAccountId === ctx.accountId) &&
      (m.role !== 'support' || resource.caseAssignedAccountId === ctx.accountId),
  );
}
