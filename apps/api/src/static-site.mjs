import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { join, relative, extname, sep } from 'node:path';

const forever = 'public, max-age=31536000, immutable';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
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

const compressed = (body, quality = 11) => ({
  gzip: gzipSync(body, { level: quality > 9 ? 9 : 6 }),
  br: brotliCompressSync(body, {
    params: {
      [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
      [constants.BROTLI_PARAM_QUALITY]: quality,
    },
  }),
});
const digest = body => createHash('sha256').update(body).digest('base64url');
/** Every module that `entry` needs before it can run, in the order it is met. `import()` waits until it is asked for. */
export function moduleGraph(files, entry) {
  const found = new Set();
  const visit = path => {
    if (found.has(path)) return;
    found.add(path);
    const code = files.get(path)?.body.toString();
    if (code === undefined) throw new Error('Missing module ' + path);
    for (const [, to] of code.matchAll(/\b(?:from|import)\s*['"](\.\.?\/[^'"]+)['"]/g))
      visit(new URL(to, 'http://site' + path).pathname);
  };
  visit(entry);
  return [...found];
}

/**
 * Loads the whole site into memory once: only files that exist at start-up can ever be served.
 *
 * Scripts and styles are served under /r/<release>/, a digest of all of them, so a phone keeps them for good and
 * asks only for the page itself. The page names every module it needs, so they travel together instead of one
 * import after another. Imports are relative, which keeps them inside their release without a build step.
 */
export async function loadSite(root) {
  const files = new Map();
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !types[extname(entry.name)]) continue;
    const full = join(entry.parentPath, entry.name);
    files.set('/' + relative(root, full).split(sep).join('/'), {
      body: await readFile(full),
      type: types[extname(entry.name)],
    });
  }
  const index = files.get('/index.html');
  if (!index) throw new Error('Site has no index.html');
  const versioned = [...files.keys()].filter(p => /^\/(js|css)\//.test(p)).sort();
  const release = digest(versioned.map(p => p + digest(files.get(p).body)).join('\n')).slice(0, 12);
  const base = '/r/' + release;
  index.body = Buffer.from(
    index.body
      .toString()
      .replace(/(href|src)="(\/(?:js|css)\/)/g, `$1="${base}$2`)
      .replace(/[ \t]*<script type="module" src="[^"]*?(\/js\/[^"]+)">/, (script, entry) => {
        const links = moduleGraph(files, entry).slice(1);
        return links.map(p => `    <link rel="modulepreload" href="${base}${p}" />\n`).join('') + script;
      }),
  );
  // The first install must also work if the idle imports happened before the worker took control.
  // Include the dependency closure of the offline screens, without preloading it on every online page.
  const worker = files.get('/sw.js');
  if (worker) {
    const offline = [
      ...new Set(
        ['/js/views/lights.js', '/js/service-components.js', '/js/views/catalogue.js'].flatMap(entry =>
          moduleGraph(files, entry),
        ),
      ),
    ];
    const paths = offline.map(path => base + path);
    worker.body = Buffer.from(
      worker.body.toString().replace('/* offline modules */', paths.map(p => JSON.stringify(p)).join(',')),
    );
  }
  for (const [path, file] of files) {
    const ext = extname(path);
    file.etag = `"${digest(file.body).slice(0, 22)}"`;
    if (!['.woff2', '.png', '.webp', '.jpg'].includes(ext)) Object.assign(file, compressed(file.body));
    file.cache =
      ext === '.woff2'
        ? forever
        : path.startsWith('/img/')
          ? 'public, max-age=86400, stale-while-revalidate=2592000' // a changed photograph is seen within a day
          : 'no-cache';
  }
  // The page as one address shows it, with its own title and picture. The same few are asked for again and again.
  const marks = /<!-- head -->[\s\S]*<!-- \/head -->/,
    made = new Map();
  if (!marks.test(index.body)) throw new Error('The page has no place for its head');
  const pageWith = head => {
    if (!made.has(head)) {
      if (made.size >= 300) made.delete(made.keys().next().value);
      const body = Buffer.from(index.body.toString().replace(marks, () => head));
      made.set(head, { ...index, body, etag: `"${digest(body).slice(0, 22)}"`, ...compressed(body, 5) });
    }
    return made.get(head);
  };
  /** Answers true when the request was for the site. `describe` tells what a page is about, from its address. */
  async function serve(req, res, describe) {
    if (!['GET', 'HEAD'].includes(req.method)) return false;
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      return false;
    }
    if (path.startsWith('/v1/') || path.startsWith('/health/')) return false;
    // A page opened before the last release may still ask for one of its scripts. It gets today's, and does not keep it.
    const [, asked, inside] = /^\/r\/([\w-]+)(\/(?:js|css)\/.+)$/.exec(path) ?? [];
    // Unknown extensionless paths are app screens; unknown files are genuine 404s.
    let file = files.get(inside ?? path) ?? (extname(path) ? null : index);
    if (!file) return false;
    if (file === index && describe) {
      const { head, status } = await describe(new URL(req.url, 'http://localhost'));
      file = pageWith(head);
      res.statusCode = status;
    }
    for (const [k, v] of Object.entries(security)) res.setHeader(k, v);
    res.setHeader('Content-Type', file.type);
    res.setHeader('ETag', file.etag);
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Cache-Control', asked === release ? forever : file.cache);
    if (req.headers['if-none-match'] === file.etag) {
      res.statusCode = 304;
      res.end();
      return true;
    }
    const accepts = req.headers['accept-encoding'] ?? '';
    const coding = file.br && ['br', 'gzip'].find(c => new RegExp(`\\b${c}\\b`).test(accepts));
    if (coding) res.setHeader('Content-Encoding', coding);
    const body = coding ? file[coding] : file.body;
    res.setHeader('Content-Length', body.length);
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  }
  return Object.assign(serve, { release });
}
