import assert from 'node:assert/strict';
import test from 'node:test';
import { routePatterns } from './route-patterns.mjs';

test('the browser journey covers every declared screen once', () => {
  const paths = routePatterns();
  assert.ok(paths.length >= 40);
  assert.equal(new Set(paths).size, paths.length);
  for (const path of ['/', '/garage/:id', '/insurance', '/supplier', '/admin']) {
    assert.ok(paths.includes(path), path);
  }
});
