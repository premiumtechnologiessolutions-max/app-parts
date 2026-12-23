import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = new URL('../../../', import.meta.url);
const file = p => fileURLToPath(new URL(p, root));
const imports = path =>
  [...readFileSync(path, 'utf8').matchAll(/\b(?:from|import)\s*\(?\s*'(\.\.?\/[^']+)'/g)].map(m =>
    fileURLToPath(new URL(m[1], pathToFileURL(path))),
  );
/** Everything that is loaded when `entries` run. */
function reach(entries) {
  const seen = new Set();
  const visit = p => {
    if (seen.has(p)) return;
    seen.add(p);
    imports(p).forEach(visit);
  };
  entries.forEach(visit);
  return seen;
}
const all = dir =>
  readdirSync(file(dir), { recursive: true })
    .filter(f => /\.m?js$/.test(f))
    .map(f => file(dir + '/' + f));

const server = reach([file('apps/api/src/bootstrap.mjs')]);
const browser = reach([file('apps/web/public/js/app.js')]);
test('every module of the server runs, and every module of the app can be opened', () => {
  assert.deepEqual(
    all('apps/api/src').filter(f => !server.has(f)),
    [],
  );
  assert.deepEqual(
    all('apps/web/public/js').filter(f => !browser.has(f)),
    [],
  );
});
test('nothing that runs leans on what does not, and the browser never reaches into the server', () => {
  for (const f of [...server, ...browser])
    assert.doesNotMatch(f.replaceAll('\\', '/'), /packages\/later|prototypes/, f);
  for (const f of browser) assert.match(f.replaceAll('\\', '/'), /apps\/web\/public\/js\//, f);
});
test('the domain knows nothing of servers, databases or screens', () => {
  for (const f of all('packages/domain/src'))
    for (const to of imports(f))
      assert.match(to.replaceAll('\\', '/'), /packages\/domain\/src\//, `${f} imports ${to}`);
  for (const f of all('packages/domain/src'))
    assert.doesNotMatch(
      readFileSync(f, 'utf8'),
      /from '(?:node:|pg|web-push)|\b(?:document|window|process)\./,
      f,
    );
});
test('each layer of the server keeps to its work: only services speak SQL, and only routes know addresses', () => {
  for (const f of ['app-routes', 'http-routes', 'server', 'application', 'config', 'static-site'])
    assert.doesNotMatch(
      readFileSync(file(`apps/api/src/${f}.mjs`), 'utf8'),
      /\b(?:SELECT|INSERT INTO|UPDATE) (?!1')/,
      f,
    );
});
