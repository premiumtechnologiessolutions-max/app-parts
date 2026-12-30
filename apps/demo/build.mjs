// Makes dist/demo: the whole app as plain files, with its server and database inside the page. Anyone can try it from
// a link, on any host for files, and nothing they do reaches anybody. Usage: npm run demo:build
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { countrySite } from '../api/src/country-site.mjs';
import { market, markets } from '../../packages/domain/src/market.mjs';
import { prepareFitment } from '../../scripts/studio/fitment.mjs';
import { models } from '../../scripts/studio/cars.js';
import { catalogue } from './catalogue.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)),
  here = join(root, 'apps/demo'),
  out = join(root, 'dist/demo'),
  postgres = dirname(fileURLToPath(import.meta.resolve('@electric-sql/pglite')));
const every = dir =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(f => f.isFile())
    .map(f => join(f.parentPath, f.name));
/** Changes a text and insists that there was something to change, so that a rename in the app is noticed here. */
const change = (text, ...changes) =>
  changes.reduce((s, [from, to]) => {
    const next = s.replace(from, to);
    if (next === s) throw new Error(`Nothing to change for ${from}`);
    return next;
  }, text);

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'engine'), { recursive: true });

// Generate the opening offers from the actual migrated shop. The seed already imports the cars.
// Ship the successful setup inputs instead of duplicating PostgreSQL's template databases on every phone.
const dir = mkdtempSync(join(tmpdir(), '961-'));
const setup = [];
let listings, snapshot;
try {
  const database = join(dir, 'shop');
  for (const script of ['migrate', 'seed-demo']) {
    const record = join(dir, script + '.json');
    execFileSync(
      process.execPath,
      ['--import', pathToFileURL(join(here, 'stand-ins/embedded.mjs')).href, `scripts/${script}.mjs`],
      {
        cwd: root,
        stdio: 'inherit',
        env: {
          ...process.env,
          MARKET_CODE: 'LB',
          DEMO_DATABASE: database,
          DEMO_RECORD: record,
          DATABASE_URL: 'postgres://demo/demo',
        },
      },
    );
    setup.push(...JSON.parse(readFileSync(record, 'utf8')));
  }
  const db = await PGlite.create(database, { extensions: { pg_trgm } });
  try {
    await prepareFitment({
      query: async (text, values) => {
        const result = await db.query(text, values);
        setup.push([text, values]);
        return result;
      },
    });
    listings = await catalogue(db);
    // Local presentation kits have no network cost. Save the pristine database before any user session.
    for (const sql of [
      'VACUUM FULL',
      'VACUUM ANALYZE',
      'SET wal_recycle=off',
      'CHECKPOINT',
      'SELECT pg_switch_wal()',
      'CHECKPOINT',
      'SELECT pg_switch_wal()',
      'CHECKPOINT',
    ])
      await db.exec(sql);
    snapshot = Buffer.from(await (await db.dumpDataDir('gzip')).arrayBuffer());
  } finally {
    await db.close();
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
const filled = gzipSync(JSON.stringify(setup), { level: 9 });
const pieces = {};
const piece = (name, bytes, packed, directory = out) => {
  const chunks = [];
  const block = 384 * 1024;
  for (let i = 0; i < bytes.length; i += block) {
    const part = bytes.subarray(i, i + block);
    const hash = createHash('sha256').update(part).digest('hex');
    const path = `engine/assets/${name}-${hash}.bin`;
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), part);
    chunks.push({ path, size: part.length });
  }
  pieces[name] = { chunks, size: bytes.length, packed };
};
const shipped = file => readFileSync(join(postgres, file));
for (const [name, file] of [
  ['postgres', 'pglite.wasm'],
  ['initdb', 'initdb.wasm'],
  ['system', 'pglite.data'],
])
  piece(name, gzipSync(shipped(file), { level: 9 }), true);
piece('trgm', shipped('pg_trgm.tar.gz'), false);
piece('demo', filled, true);
const weight = Object.values(pieces).reduce((sum, p) => sum + p.size, 0);
if (weight > 7300000) throw Error('Stock download exceeded budget: ' + weight);
console.log(
  'Embedded stock runtime and fixtures: ' + weight + ' bytes (' + filled.length + ' for the catalogue)',
);
await build({
  entryPoints: [join(here, 'worker.js')],
  outfile: join(out, 'engine/engine.js'),
  external: ['./pieces.js'],
  bundle: true,
  minify: true,
  format: 'esm',
  platform: 'browser',
  target: 'safari16.4',
  logLevel: 'warning',
  plugins: [
    {
      name: 'stand-ins',
      setup(b) {
        const instead = (filter, file) =>
          b.onResolve({ filter }, () => ({ path: join(here, 'stand-ins', file) }));
        instead(/^node:crypto$/, 'crypto.mjs');
        instead(/^web-push$/, 'web-push.mjs');
        instead(/^jpeg-js$/, 'jpeg.mjs');
        instead(/json-body\.mjs$/, 'json-body.mjs');
        // PGlite asks for these only when it runs in Node.
        b.onResolve({ filter: /^(node:)?(fs|fs\/promises|path|module|url|util|zlib|crypto)$/ }, a => ({
          path: a.path,
          namespace: 'node-only',
        }));
        b.onLoad({ filter: /./, namespace: 'node-only' }, () => ({ contents: 'export default {}' }));
      },
    },
  ],
});

// 3. The app as it is, except that files are found beside the page and the address is kept by bridge.js.
cpSync(join(root, 'apps/web/public'), out, { recursive: true });
for (const f of [
  'sw.js',
  'app.webmanifest',
  'shop.webmanifest',
  'icon-512.png',
  'img/cars',
  'img/share',
  'img/shortcuts',
])
  rmSync(join(out, f), { recursive: true });
for (const f of every(join(out, 'js'))) {
  let s = readFileSync(f, 'utf8');
  // Words are left alone: "location." is also the end of a sentence.
  const words = f.endsWith('-words.js') || ['locales', 'domain'].includes(basename(dirname(f)));
  if (!words)
    s = s
      .replace(/(?<![\w.])history(?=[.[])/g, 'trail')
      .replace(/(?<![\w.])location\./g, 'where.')
      .replace(/\blocalStorage\b/g, 'parent.demoStorage')
      .replace(/\bsessionStorage\b/g, 'parent.demoForms[window.name]');
  if (f.endsWith('app.js'))
    s = change(
      s,
      [
        /^if \('serviceWorker' in navigator\).*$/m,
        "addEventListener('demo-refresh', async () => { Object.assign(store,(await api.config()).me); await refresh(); });",
      ],
      [/^.*link\[rel=manifest\].*$/m, ''],
    );
  writeFileSync(f, s);
}
const css = join(out, 'css/base.css');
writeFileSync(css, change(readFileSync(css, 'utf8'), [/url\(\/fonts\//g, 'url(../fonts/']));
writeFileSync(
  join(out, 'app.html'),
  change(
    readFileSync(join(root, 'apps/web/public/index.html'), 'utf8'),
    [
      /<!-- head -->[\s\S]*<!-- \/head -->/,
      '<title>961 Auto Parts</title>\n    <script src="bridge.js"></script>',
    ],
    [/<link rel="icon"[\s\S]*(?=<link rel="stylesheet" href="\/css\/tokens)/, ''],
    [/(href|src)="\/(css|js)\//g, '$1="$2/'],
  ),
);
for (const f of ['bridge.js', 'demo.css', 'index.html']) cpSync(join(here, f), join(out, f));
// Deliver the tour as one module, including the small badges and product photos used by its buttons.
// Keep licensed vehicle photos separate, with the original photo credit links.
const studio = join(root, 'scripts/studio');
function images(folder, names) {
  const dir = join(out, 'img', folder);
  const urls = Object.fromEntries(
    (names ?? readdirSync(dir)).map(name => {
      const type = name.endsWith('.svg') ? 'svg+xml' : name.split('.').at(-1);
      return [name, 'data:image/' + type + ';base64,' + readFileSync(join(dir, name)).toString('base64')];
    }),
  );
  return JSON.stringify(urls);
}
cpSync(join(studio, 'demo.css'), join(out, 'tour.css'));
writeFileSync(
  join(out, 'tour.html'),
  change(
    readFileSync(join(studio, 'index.html'), 'utf8'),
    ['/demo.css', '/tour.css'],
    [
      '<script type="module" src="/demo.js">',
      '<script src="/bridge.js"></script><script type="module" src="/tour.js">',
    ],
  ),
);
const tourSource = change(
  readFileSync(join(studio, 'demo.js'), 'utf8'),
  [/from '\/js\//g, "from './js/"],
  [
    'const openingOffers = null;',
    'const openingOffers = () => parent.demoReady ? null : ' + JSON.stringify(listings) + '[active][kind];',
  ],
  [/src="\/img\/insurance\/\$\{p\.logo\}"/g, 'src="${logos[p.logo]}"'],
  [/\bsessionStorage\b/g, 'parent.demoForms.tour'],
  [
    'async function restore() {',
    'async function restore() {\n  if (!parent.demoReady && !parent.demoForms.tour.getItem(key)) return;',
  ],
  [
    "history.replaceState(null, '', insurance ? '/demo#insurance' : '/demo');",
    'parent.setInsurance(insurance);',
  ],
);
await build({
  stdin: { contents: 'const logos=' + images('insurance') + ';\n' + tourSource, resolveDir: out },
  outfile: join(out, 'tour.js'),
  bundle: true,
  minify: true,
  platform: 'browser',
  format: 'esm',
  target: 'safari16.4',
  plugins: [
    {
      name: 'tour-assets',
      setup(b) {
        b.onResolve({ filter: /^\.\/(cars|offers)\.js$/ }, args => ({ path: join(studio, args.path) }));
        b.onLoad({ filter: /[\\/]visuals\.js$/ }, ({ path }) => {
          const badges = images('makes', [
            ...new Set(models.map(c => c.make.toLowerCase().replace(/[^a-z0-9]/g, '') + '.png')),
          ]);
          const parts = images('part-thumbs', ['oil_filter.webp', 'brake_pads.webp', 'headlamp.webp']);
          const visuals = change(
            readFileSync(path, 'utf8'),
            [
              'loading="lazy" src="/img/makes/${markKey(make)}.png"',
              'src="${badges[markKey(make)+\'.png\']}"',
            ],
            [
              'src="/img/part-thumbs/${kind}.webp" width="240" height="240" alt="" loading="lazy"',
              'src="${parts[kind+\'.webp\']}" width="480" height="480" alt=""',
            ],
          );
          return {
            contents: 'const badges=' + badges + ', parts=' + parts + ';\n' + visuals,
            loader: 'js',
            resolveDir: dirname(path),
          };
        });
      },
    },
  ],
});
// Render the standalone country directory without starting the local-only studio server.
const countries = countrySite({ pack: market, preview: false });
for (const { code } of markets)
  for (const lang of ['ar', 'en']) {
    const res = {
      setHeader() {},
      end(html) {
        if (res.statusCode !== 200) throw Error('Could not render market ' + code);
        writeFileSync(
          join(out, code + '-' + lang + '.html'),
          change(
            html,
            [/\/markets\/([A-Z]{2})\?lang=(ar|en)/g, '/$1-$2.html'],
            ['href="?lang=', 'href="/' + code + '-'],
            [/(href="\/[A-Z]{2}-(ar|en))"/, '$1.html"'],
            ['href="/" class="btn wide"', 'href="/app.html" class="btn wide"'],
          ),
        );
      },
    };
    countries({ method: 'GET', url: '/markets/' + code + '?lang=' + lang, headers: {} }, res);
  }
cpSync(join(here, 'page.js'), join(out, 'page.js'));
// Each release carries its own read-only asset list, loaded directly by the worker.
const manifest = dir =>
  writeFileSync(join(dir, 'engine/pieces.js'), 'export default ' + JSON.stringify(pieces) + ';');
manifest(out);
const kit = join(root, 'dist/local-seed');
rmSync(kit, { recursive: true, force: true });
delete pieces.demo;
piece('snapshot', snapshot, false, kit);
manifest(kit);
const files = every(out);
console.log(
  `dist/demo: ${files.length} files, ${Math.round(files.reduce((n, f) => n + statSync(f).size, 0) / 1e6)} MB`,
);
