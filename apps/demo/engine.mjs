// The app's own server and its own PostgreSQL, inside the visitor's tab. These are the routes, services and database
// functions of the real thing; only the socket, the disk and WhatsApp are missing. Nothing leaves the phone.
import { PGlite } from '@electric-sql/pglite';
import { clientOf } from './stand-ins/pg.mjs';
import { createAppRoutes } from '../api/src/app-routes.mjs';
import { createTestCodes } from '../api/src/phone-codes.mjs';
import { createSessions, hashToken, newToken, requireSameOriginWrite } from '../api/src/session.mjs';

const text = new TextEncoder();
globalThis.Buffer ??= {
  byteLength: s => text.encode(s).length,
  from: (s, how) => (how === 'hex' ? Uint8Array.from(s.match(/../g), x => parseInt(x, 16)) : text.encode(s)),
};

/** Brings the pieces and unpacks them, telling how much of the whole is here. */
async function bring(pieces, tell) {
  const whole = pieces.reduce((n, p) => n + p.size, 0);
  let here = 0;
  return Promise.all(
    pieces.map(async ({ path, packed }) => {
      const res = await fetch(new URL(path, document.baseURI));
      if (!res.ok) throw new Error(`${path}: ${res.status}`);
      const chunks = [],
        reader = res.body.getReader();
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        chunks.push(part.value);
        here += part.value.length;
        tell(Math.min(1, here / whole));
      }
      const blob = new Blob(chunks);
      return packed ? new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob() : blob;
    }),
  );
}
const compiled = async blob => WebAssembly.compile(await blob.arrayBuffer());

export async function start(pieces, tell) {
  const { postgres, initdb, system, trgm, demo } = pieces,
    [wasm, first, files, words, data] = await bring([postgres, initdb, system, trgm, demo], tell),
    // It looks at the end of the address to know what the file is.
    bundlePath = new URL(URL.createObjectURL(words) + '#pg_trgm.tar.gz');
  const client = clientOf(
    await PGlite.create({
      pgliteWasmModule: await compiled(wasm),
      initdbWasmModule: await compiled(first),
      fsBundle: files,
      loadDataDir: new File([data], 'demo.tar.gz', { type: 'application/x-gzip' }),
      extensions: {
        pg_trgm: { name: 'pg_trgm', setup: async (_, emscriptenOpts) => ({ emscriptenOpts, bundlePath }) },
      },
    }),
  );
  const sessions = createSessions(client),
    cookies = { driver: '', shop: '', admin: '' }; // three people share this tab
  const route = createAppRoutes({
    client,
    sessions,
    authenticate: async req => {
      const ctx = await sessions.resolve(req.headers.cookie);
      if (ctx) requireSameOriginWrite(req);
      return ctx;
    },
    limit: () => true, // there is nobody else here to protect
    demo: true,
    codes: createTestCodes(),
    logger: console,
  });
  async function ask(who, url, { method = 'GET', headers = {}, body } = {}) {
    if (url === '/health/live') return { status: 200, text: '{"status":"alive"}' };
    const low = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
    try {
      const r = await route({ method, url, text: body, headers: { ...low, cookie: cookies[who] } });
      if (!r) return { status: 404, text: '{"error":{"code":"NOT_FOUND"}}' };
      if (r.headers?.['Set-Cookie']) cookies[who] = r.headers['Set-Cookie'].split(';')[0];
      return { status: r.status, text: r.text ?? JSON.stringify(r.body) };
    } catch (e) {
      console.error(method, url.split('?')[0], e.code ?? '', e.message);
      return { status: 500, text: '{"error":{"code":"INTERNAL_ERROR"}}' };
    }
  }

  // Lets the shop's side into all three invented shops, so that every order finds somebody, and the admin's side in.
  const post = async (who, url, body = {}) => {
    const headers = { 'X-App-Parts': '1', 'Content-Type': 'application/json' },
      r = await ask(who, url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (r.status >= 300) throw new Error(`${url}: ${r.status}`);
  };
  await post('shop', '/v1/session');
  await post('admin', '/v1/session');
  for (const { id } of (await client.query("SELECT id FROM organizations WHERE status='active'")).rows) {
    const token = newToken();
    await client.query('UPDATE organizations SET phone=$2 WHERE id=$1 AND phone IS NULL', [
      id,
      '+9611000000',
    ]);
    await client.query(
      "INSERT INTO supplier_invites(token_hash,organization_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",
      [hashToken(token), id],
    );
    await post('shop', '/v1/supplier/invites/redeem', { token });
  }
  const token = newToken();
  await client.query(
    "INSERT INTO admin_invites(token_hash,name,expires_at) VALUES($1,$2,now()+interval '30 minutes')",
    [hashToken(token), 'تجربة'],
  );
  await post('admin', '/v1/admin/redeem', { token });
  return { ask };
}
