// A portable, read-only copy of the exact static release. The synthetic database still runs inside the tab.
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = fileURLToPath(new URL('./', import.meta.url));
const dir = join(root, 'static');
const { routes } = JSON.parse(readFileSync(join(root, 'config.json'), 'utf8'));
const types = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.bin': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
};
const files = new Map();
for (const item of readdirSync(dir, { recursive: true, withFileTypes: true })) {
  if (!item.isFile() || !Object.hasOwn(types, extname(item.name)) || item.name.startsWith('.')) continue;
  const path = join(item.parentPath, item.name);
  const route = '/' + relative(dir, path).split(sep).join('/');
  files.set(route, { data: readFileSync(path), type: types[extname(path)] });
}
for (const route of ['/', '/demo', '/insurance', '/demo/', '/insurance/'])
  files.set(route, files.get('/index.html'));
const manifest = files
  .get('/engine/pieces.js')
  ?.data.toString()
  .match(/engine\/assets\/[a-z0-9]+-[a-f0-9]{64}\.bin/g);
if (
  !files.has('/') ||
  !files.has('/engine/engine.js') ||
  !files.has('/page.js') ||
  !manifest ||
  !manifest.every(f => files.has('/' + f))
)
  throw Error('Incomplete release');
const host = '127.0.0.1';
let address;
const server = createServer((req, res) => {
  if (
    req.headers.host !== address ||
    !['GET', 'HEAD'].includes(req.method) ||
    req.headers['sec-fetch-site'] === 'cross-site'
  ) {
    res.writeHead(403).end();
    return;
  }
  const path = req.url.split('?')[0];
  const file = files.get(path);
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    ...routes[0].headers,
    'Content-Type': file.type,
    'Content-Length': file.data.length,
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Cache-Control': 'private, max-age=3600',
  });
  res.end(req.method === 'HEAD' ? undefined : file.data);
});
server.listen(0, host, () => {
  address = host + ':' + server.address().port;
  const url = 'http://' + address + '/';
  console.log(
    '961 Auto Parts | Lebanon\n' + url + '\nKeep this window open during the demo. Press Ctrl+C to close.',
  );
  if (process.send) process.send(url);
  else if (process.platform === 'win32' && process.argv.includes('--open')) {
    spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true, stdio: 'ignore' }).on(
      'error',
      () => console.log(url),
    );
  }
});
function close() {
  server.close();
  server.closeAllConnections();
}
process.once('SIGINT', close);
process.once('SIGTERM', close);
if (process.send) process.once('disconnect', close);
