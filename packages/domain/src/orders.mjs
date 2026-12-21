const transitions = Object.freeze({
  pending_payment: ['paid', 'cancelled'],
  paid: ['processing', 'refund_pending'],
  processing: ['shipped', 'refund_pending'],
  shipped: ['delivered'],
  delivered: ['return_requested'],
  return_requested: ['delivered', 'refund_pending'],
  refund_pending: ['refunded'],
  refunded: [],
  cancelled: [],
});
export function advanceOrder(order, next, expectedVersion) {
  if (
    !order ||
    !Number.isSafeInteger(order.version) ||
    order.version < 0 ||
    order.version >= Number.MAX_SAFE_INTEGER ||
    order.version !== expectedVersion
  )
    throw new Error('Stale order version');
  if (!Object.hasOwn(transitions, order.state) || !transitions[order.state].includes(next))
    throw new Error('Invalid order transition');
  return { ...order, state: next, version: order.version + 1 };
}
// Caller must verify payment/fulfillment evidence and authorization before transition.
