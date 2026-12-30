import assert from 'node:assert/strict';
import test from 'node:test';
import { draft, forgetSessionForms } from '../public/js/memory.js';

test('a successful order and a rejected order leave other uncertain attempts intact without storage', () => {
  forgetSessionForms();
  const a = draft.requestId('A', 2, 'car', 6);
  const b = draft.requestId('B', 1, null, 1);
  const c = draft.requestId('A', 1, 'car', 6);
  assert.notEqual(a, c);
  draft.clear(b);
  draft.resolve(c);
  assert.equal(draft.pending('B', 1), undefined);
  assert.equal(draft.pending('A', 1, 'car'), undefined);
  assert.equal(draft.requestId('A', 2, 'car', 7), a);
  assert.equal(draft.pending('A', 2, 'car').version, 6);
  draft.clear(a);
  assert.notEqual(draft.requestId('A', 2, 'car', 7), a);
});

test('legacy request survives reload alongside a new attempt without saving contact data in retry keys', async () => {
  const saved = new Map([['ap.request', JSON.stringify({ offer: 'A', quantity: 1, id: 'legacy' })]]);
  globalThis.sessionStorage = {
    getItem: k => saved.get(k),
    setItem: (k, v) => saved.set(k, v),
    removeItem: k => saved.delete(k),
  };
  try {
    const first = await import('../public/js/memory.js?first');
    first.draft.contact = { address: 'Private street' };
    const id = first.draft.requestId('B', 3, null, 4, 5);
    const next = await import('../public/js/memory.js?reload');
    assert.equal(next.draft.requestId('A', 1), 'legacy');
    assert.equal(next.draft.pending('A', 2).id, 'legacy');
    assert.deepEqual(next.draft.pending('B', 5), {
      offer: 'B',
      requested: 5,
      quantity: 3,
      vehicle: null,
      id,
      version: 4,
    });
    assert.equal(next.draft.requestId('B', 1, null, 7, 5), id);
    assert.doesNotMatch(saved.get('ap.request'), /Private street|address/);
    next.forgetSessionForms();
    assert.equal(next.draft.pending('A', 1), undefined);
    assert.equal(next.draft.pending('B', 5), undefined);
  } finally {
    delete globalThis.sessionStorage;
  }
});
