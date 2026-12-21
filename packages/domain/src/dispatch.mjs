const transitions = Object.freeze({
  requested: ['assigned', 'cancelled'],
  assigned: ['en_route', 'cancelled'],
  en_route: ['arrived', 'cancelled'],
  arrived: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
});
export function canTransition(from, to) {
  return Object.hasOwn(transitions, from) && transitions[from].includes(to);
}
export function transitionDispatch(request, next, actorId, timestamp) {
  if (!request || !canTransition(request.status, next)) throw new Error('Invalid dispatch transition');
  if (typeof actorId !== 'string' || !actorId.trim()) throw new Error('Actor required');
  if (typeof timestamp !== 'string' || !Number.isFinite(Date.parse(timestamp)))
    throw new Error('Valid timestamp required');
  return {
    ...request,
    status: next,
    audit: [...(request.audit ?? []), { from: request.status, to: next, actorId, timestamp }],
  };
}
// Pure domain rule only: callers must enforce authorization and atomic persistence.
