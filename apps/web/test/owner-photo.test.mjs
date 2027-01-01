import test from 'node:test';
import assert from 'node:assert/strict';
import { ownerPhoto, storePhoto, clearPhoto, compressedPhoto } from '../public/js/owner-photo.js';

function storageForTest(t, storage) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else delete globalThis.localStorage;
  });
}

const first = 'data:image/jpeg;base64,/9j/2Q==';
const second = 'data:image/jpeg;base64,/9j/4AA=';
test('car photos are independent and a failed replacement leaves the old photo intact', t => {
  const photos = new Map();
  let full = false;
  storageForTest(t, {
    getItem: k => photos.get(k) ?? null,
    setItem(k, v) {
      if (full) throw new Error('quota');
      photos.set(k, v);
    },
    removeItem: k => photos.delete(k),
  });
  storePhoto('car-a', first);
  storePhoto('car-b', second);
  full = true;
  assert.throws(() => storePhoto('car-a', second), /quota/);
  assert.equal(ownerPhoto('car-a'), first);
  assert.ok(clearPhoto('car-a'));
  assert.equal(ownerPhoto('car-a'), null);
  assert.equal(ownerPhoto('car-b'), second);
  assert.throws(() => storePhoto('', first), /photo/);
  assert.throws(() => storePhoto('car-b', 'https://example.com/vehicle.jpg'), /photo/);
  assert.equal(ownerPhoto('car-b'), second);
});
test('blocked storage does not break the garage or report a successful removal', t => {
  const denied = () => {
    throw new Error('storage blocked');
  };
  storageForTest(t, { getItem: denied, setItem: denied, removeItem: denied });
  assert.equal(ownerPhoto('car'), null);
  assert.equal(clearPhoto('car'), false);
  assert.throws(() => storePhoto('car', first), /storage blocked/);
});
test('oversized or unsupported images are refused before decoding', async () => {
  for (const file of [
    { type: 'image/jpeg', size: 12000001 },
    { type: 'image/svg+xml', size: 1 },
    { type: 'text/plain', size: 1 },
  ])
    await assert.rejects(compressedPhoto(file), { message: 'file' });
});
