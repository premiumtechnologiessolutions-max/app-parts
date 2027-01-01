// Create an isolated Vercel Build Output API directory. Never copy project secrets or source folders.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = join(root, 'dist/vercel/.vercel/output');
const files = join(root, 'dist/demo');
const { headers, rewrites } = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
const routes = [
  {
    src: '/(.*)',
    headers: Object.fromEntries(headers[0].headers.map(({ key, value }) => [key, value])),
    continue: true,
  },
  {
    src: '/(.*)\\.m?js$',
    headers: { 'Content-Type': 'application/javascript; charset=utf-8' },
    continue: true,
  },
  {
    src: headers[1].source,
    headers: Object.fromEntries(headers[1].headers.map(({ key, value }) => [key, value])),
    continue: true,
  },
  { src: '/', dest: '/index.html' },
  ...rewrites.map(({ source, destination }) => ({ src: source + '/?', dest: destination })),
  { handle: 'filesystem' },
];
const entries = readdirSync(files, { recursive: true, withFileTypes: true });
for (const entry of entries) {
  if (
    entry.name.startsWith('.') ||
    entry.isSymbolicLink() ||
    (!entry.isDirectory() && !/\.(bin|css|html|jpg|m?js|png|svg|txt|webp|woff2)$/.test(entry.name))
  )
    throw Error('Unexpected demo asset ' + entry.name);
}
if (!readFileSync(join(files, 'index.html'), 'utf8').includes('data-side="tour"'))
  throw Error('Build the demo first');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(files, join(out, 'static'), { recursive: true });
writeFileSync(join(out, 'config.json'), JSON.stringify({ version: 3, routes }, null, 2));
console.log('Staged ' + entries.filter(e => e.isFile()).length + ' static files in dist/vercel.');
