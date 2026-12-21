import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceKm, rankProviders } from '../src/roadside-matching.mjs';
const request = { latitude: 33.9, longitude: 35.5, category: 'battery' };
const p = {
  ...request,
  id: 'a',
  organizationStatus: 'active',
  verificationState: 'verified',
  acceptingRequests: true,
  hasAvailableTechnician: true,
  categories: ['battery'],
  radiusKm: 20,
};
test('identical coordinates have zero distance', () => assert.equal(distanceKm(request, p), 0));
test('excludes unverified, unavailable and wrong specialty', () =>
  assert.deepEqual(
    rankProviders(request, [
      { ...p, verificationState: 'pending' },
      { ...p, hasAvailableTechnician: false },
      { ...p, categories: ['tow'] },
    ]),
    [],
  ));
test('excludes outside coverage and ranks nearest first', () =>
  assert.deepEqual(
    rankProviders(request, [{ ...p, id: 'far', latitude: 35 }, { ...p, id: 'near', latitude: 33.91 }, p]).map(
      x => x.id,
    ),
    ['a', 'near'],
  ));
test('rejects invalid request coordinates', () =>
  assert.throws(() => rankProviders({ ...request, latitude: 100 }, [])));
