import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { join, relative, extname, sep } from 'node:path';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};
const security = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'Referrer-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'geolocation=(self), camera=(), microphone=(), payment=()',
};

/** Loads the whole site into memory once: only files that exist at start-up can ever be served. */
export async function loadSite(root) {
  const files = new Map();
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !types[extname(entry.name)]) continue;
    const full = join(entry.parentPath, entry.name),
      body = await readFile(full),
      ext = extname(entry.name);
    files.set('/' + relative(root, full).split(sep).join('/'), {
      body,
      type: types[ext],
      etag: '"' + createHash('sha256').update(body).digest('base64url').slice(0, 22) + '"',
      gzip: ['.woff2', '.png', '.webp'].includes(ext) ? null : gzipSync(body),
      font: ext === '.woff2',
    });
  }
  if (!files.has('/index.html')) throw new Error('Site has no index.html');
  return function serve(req, res) {
    if (!['GET', 'HEAD'].includes(req.method)) return false;
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      return false;
    }
    if (path.startsWith('/v1/') || path.startsWith('/health/')) return false;
    // Unknown extensionless paths are app screens; unknown files are genuine 404s.
    const file = files.get(path) ?? (extname(path) ? null : files.get('/index.html'));
    if (!file) return false;
    for (const [k, v] of Object.entries(security)) res.setHeader(k, v);
    res.setHeader('Content-Type', file.type);
    res.setHeader('ETag', file.etag);
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Cache-Control', file.font ? 'public, max-age=31536000, immutable' : 'no-cache');
    if (req.headers['if-none-match'] === file.etag) {
      res.statusCode = 304;
      res.end();
      return true;
    }
    const zip = file.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    if (zip) res.setHeader('Content-Encoding', 'gzip');
    const body = zip ? file.gzip : file.body;
    res.setHeader('Content-Length', body.length);
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  };
}
