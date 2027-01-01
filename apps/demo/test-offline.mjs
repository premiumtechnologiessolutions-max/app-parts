import { fork } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
const launch = process.argv[2] || new URL('../../dist/961-Offline/offline.mjs', import.meta.url);
const server = fork(launch, []);
const ended = once(server, 'exit');
try {
  const [url] = await Promise.race([once(server, 'message'), ended]);
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
  for (const path of ['config.json', 'offline.mjs', 'v1/me/orders', 'demo-action', '.env.local']) {
    assert.equal((await fetch(url + path)).status, 404);
  }
  assert.equal((await fetch(url, { method: 'POST' })).status, 403);
  assert.match((await fetch(url)).headers.get('content-security-policy'), /frame-ancestors 'self'/);
  const test = fork(new URL('./test.mjs', import.meta.url), [], { env: { ...process.env, BASE_URL: url } });
  const [result] = await once(test, 'exit');
  assert.equal(result, 0);
} finally {
  if (server.connected) server.disconnect();
  await ended;
}
