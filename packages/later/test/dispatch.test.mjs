import test from 'node:test';
import assert from 'node:assert/strict';
import { canTransition, transitionDispatch } from '../src/dispatch.mjs';
test('valid assignment', () => assert.equal(canTransition('requested', 'assigned'), true));
test('cannot skip arrival', () => assert.equal(canTransition('assigned', 'completed'), false));
test('terminal states and unknown states reject transitions', () => {
  for (const state of ['completed', 'cancelled', '__proto__', 'unknown'])
    assert.equal(canTransition(state, 'assigned'), false);
});
test('transition preserves original and records audit', () => {
  const original = { status: 'requested', audit: [] };
  const next = transitionDispatch(original, 'assigned', 'dispatcher-1', '2026-01-01T00:00:00Z');
  assert.equal(original.status, 'requested');
  assert.equal(original.audit.length, 0);
  assert.equal(next.status, 'assigned');
  assert.equal(next.audit[0].actorId, 'dispatcher-1');
});
test('invalid actor and timestamp rejected', () => {
  assert.throws(() => transitionDispatch({ status: 'requested' }, 'assigned', '', '2026-01-01T00:00:00Z'));
  assert.throws(() => transitionDispatch({ status: 'requested' }, 'assigned', 'a', 'invalid'));
});
